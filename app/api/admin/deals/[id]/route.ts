/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import {
  DEALS_COLLECTION,
  computeDealStatus,
  revalidatePublicDealsCaches,
  type DealDocument,
} from "@/lib/services/deals";
import { recordOwnerEventSafely } from "@/lib/owner-notifications/notification-service";
import { cancelDealReminders } from "@/lib/owner-notifications/scheduler";

export const dynamic = "force-dynamic";

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid deal ID." }, { status: 400 });
    }

    const db = await getDb();
    const deal = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: new ObjectId(id) });
    if (!deal) {
      return NextResponse.json({ error: "Deal not found." }, { status: 404 });
    }

    const body = await req.json();
    const action = String(body.action || "").trim();
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";

    const now = new Date();
    const updateSet: Record<string, any> = { updatedAt: now };

    if (action === "disable") {
      updateSet.adminDisabled = true;
      updateSet.adminDisabledReason = reason || "Disabled by Super Admin";
      updateSet.publicationStatus = "paused";
      updateSet.pausedAt = now;
    } else if (action === "enable") {
      updateSet.adminDisabled = false;
      updateSet.adminDisabledReason = "";
      updateSet.approvalStatus = "approved";
    } else if (action === "pause") {
      updateSet.publicationStatus = "paused";
      updateSet.pausedAt = now;
    } else if (action === "resume") {
      updateSet.adminDisabled = false;
      updateSet.publicationStatus = "published";
      updateSet.approvalStatus = "approved";
      updateSet.pausedAt = null;
    } else if (action === "approve") {
      updateSet.approvalStatus = "approved";
      updateSet.adminDisabled = false;
    } else if (action === "reject") {
      updateSet.approvalStatus = "rejected";
      updateSet.adminDisabledReason = reason || "Rejected by Super Admin";
    } else {
      return NextResponse.json({ error: "Unsupported admin action." }, { status: 400 });
    }

    await db.collection(DEALS_COLLECTION).updateOne(
      { _id: deal._id },
      { $set: updateSet, $inc: { version: 1 } },
    );

    // Record audit log
    await db.collection("audit_logs").insertOne({
      module: "deals",
      action: `admin_deal_${action}`,
      dealId: String(deal._id),
      propertyId: String(deal.propertyId),
      ownerId: String(deal.ownerId),
      reason,
      createdAt: now,
    });

    // Owner notification for genuine admin deal actions.
    if (deal.ownerId && (action === "disable" || action === "pause")) {
      try {
        if (action === "pause") {
          await cancelDealReminders(String(deal._id), "Deal paused by admin");
        }
        await recordOwnerEventSafely({
          eventType: action === "disable" ? "DEAL_DISABLED_BY_ADMIN" : "DEAL_PAUSED",
          eventId: `${deal._id}:${action}:${now.getTime()}`,
          ownerId: String(deal.ownerId),
          dealId: String(deal._id),
          propertyId: String(deal.propertyId),
          payload: {
            dealName: deal.title,
            dealReference: String(deal._id),
            reason: reason || undefined,
            status: action === "disable" ? "Disabled by admin" : "Paused",
          },
        });
      } catch (notifyErr) {
        console.error("[Admin Deal PATCH] Owner notification emit failed:", notifyErr);
      }
    }

    const updated = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: deal._id });

    revalidatePublicDealsCaches(String(deal.propertyId), deal.propertyType);

    return NextResponse.json({
      success: true,
      deal: updated
        ? {
          ...updated,
          _id: String(updated._id),
          propertyId: String(updated.propertyId),
          ownerId: String(updated.ownerId),
          computedStatus: computeDealStatus(updated),
        }
        : null,
    });
  } catch (error: any) {
    console.error("[Admin Deal PATCH] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update deal" },
      { status: 500 },
    );
  }
}
