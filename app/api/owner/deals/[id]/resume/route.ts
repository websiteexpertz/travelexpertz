/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  DEALS_COLLECTION,
  isPropertyApprovedAndLive,
  revalidatePublicDealsCaches,
  validateDealConfiguration,
  type DealDocument,
} from "@/lib/services/deals";
import {
  findAuthorizedOwnerPropertyById,
  serializeOwnerDeal,
} from "@/lib/services/owner-deals-helpers";
import { emitDealActivated } from "@/lib/owner-notifications/integrations";
import { scheduleDealExpiryReminders } from "@/lib/owner-notifications/scheduler";

export const dynamic = "force-dynamic";

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid deal ID." }, { status: 400 });
    }

    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const db = await getDb();
    const deal = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: new ObjectId(id) });
    if (!deal) {
      return NextResponse.json({ error: "Deal not found." }, { status: 404 });
    }

    const authProp = await findAuthorizedOwnerPropertyById(
      db,
      authResult.owner,
      String(deal.propertyId),
    );
    if (!authProp) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 });
    }

    if (deal.adminDisabled) {
      return NextResponse.json(
        {
          error:
            "This deal was disabled by Super Admin and cannot be resumed without administrator authorization.",
        },
        { status: 403 },
      );
    }

    if (!isPropertyApprovedAndLive(authProp.property, authProp.source)) {
      return NextResponse.json(
        { error: "Property must be approved and published to resume a deal." },
        { status: 409 },
      );
    }

    const validation = validateDealConfiguration({
      ...deal,
      property: authProp.property,
    });
    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const now = new Date();
    await db.collection(DEALS_COLLECTION).updateOne(
      { _id: deal._id },
      {
        $set: {
          publicationStatus: "published",
          pausedAt: null,
          updatedAt: now,
        },
        $inc: { version: 1 },
      },
    );

    const updated = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: deal._id });

    if (updated) {
      try {
        await emitDealActivated({
          ownerId: String(updated.ownerId),
          dealId: String(updated._id),
          propertyId: String(updated.propertyId),
          dealName: updated.title,
        });
        await scheduleDealExpiryReminders({
          ownerId: String(updated.ownerId),
          dealId: String(updated._id),
          propertyId: String(updated.propertyId),
          bookingEndAt: updated.bookingEndAt,
          payload: {
            dealName: updated.title,
            dealReference: String(updated._id),
            status: "Published",
          },
        });
      } catch (notifyErr) {
        console.error("[Owner Deal Resume] Owner notification emit failed:", notifyErr);
      }
    }

    revalidatePublicDealsCaches(String(deal.propertyId), authProp.summary.type);

    return NextResponse.json({
      success: true,
      deal: updated ? serializeOwnerDeal(updated, authProp.summary) : null,
    });
  } catch (error: any) {
    console.error("[Owner Deal Resume] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to resume deal" },
      { status: 500 },
    );
  }
}
