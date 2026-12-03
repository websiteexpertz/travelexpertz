/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  DEALS_COLLECTION,
  ensureDealIndexes,
  isPropertyApprovedAndLive,
  revalidatePublicDealsCaches,
  validateDealConfiguration,
  type DealDocument,
} from "@/lib/services/deals";
import {
  findAuthorizedOwnerPropertyById,
  serializeOwnerDeal,
} from "@/lib/services/owner-deals-helpers";
import { emitDealPublished } from "@/lib/owner-notifications/integrations";
import { scheduleDealExpiryReminders } from "@/lib/owner-notifications/scheduler";

export const dynamic = "force-dynamic";

async function findAuthorizedDeal(
  db: Awaited<ReturnType<typeof getDb>>,
  owner: NonNullable<Awaited<ReturnType<typeof verifyAndReconcileOwner>>["owner"]>,
  dealId: string,
) {
  if (!ObjectId.isValid(dealId)) return null;
  const deal = await db
    .collection<DealDocument>(DEALS_COLLECTION)
    .findOne({ _id: new ObjectId(dealId) });
  if (!deal) return null;

  const canonicalStrings = new Set(owner.canonicalOwnerIds.map((id) => String(id)));
  const authProp = await findAuthorizedOwnerPropertyById(db, owner, String(deal.propertyId));
  if (!authProp && !canonicalStrings.has(String(deal.ownerId))) {
    return null;
  }
  return { deal, authProp };
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const db = await getDb();
    await ensureDealIndexes(db);

    const found = await findAuthorizedDeal(db, authResult.owner, id);
    if (!found) {
      return NextResponse.json(
        { error: "Deal not found or access denied." },
        { status: 404 },
      );
    }

    // Fetch bookings associated with this deal
    const bookings = await db
      .collection("bookings")
      .find({
        $or: [
          { "dealSnapshot.dealId": id },
          { dealId: id },
        ],
      })
      .sort({ createdAt: -1 })
      .limit(50)
      .toArray();

    return NextResponse.json({
      success: true,
      deal: serializeOwnerDeal(found.deal, found.authProp?.summary || null),
      property: found.authProp?.summary || null,
      bookings: bookings.map((b) => ({
        _id: String(b._id),
        bookingReference: b.bookingReference || `BK-${String(b._id).slice(-6).toUpperCase()}`,
        guestName: b.guestName || "Guest",
        checkin: b.checkin,
        checkout: b.checkout,
        rooms: b.rooms || 1,
        nights: b.nights || 1,
        totalPrice: Number(b.totalPrice || 0),
        discountAmount: Number(b.dealSnapshot?.discountAmount || b.discountAmount || 0),
        bookingStatus: b.bookingStatus || "pending",
        paymentStatus: b.paymentStatus || "pending",
        createdAt: b.createdAt,
      })),
    });
  } catch (error: any) {
    console.error("[Owner Deal GET] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load deal" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const db = await getDb();
    await ensureDealIndexes(db);

    const found = await findAuthorizedDeal(db, authResult.owner, id);
    if (!found || !found.authProp) {
      return NextResponse.json(
        { error: "Deal not found or access denied." },
        { status: 404 },
      );
    }

    if (found.deal.adminDisabled) {
      return NextResponse.json(
        {
          error:
            "This deal has been disabled by Super Admin and cannot be modified or reactivated without administrator authorization.",
          code: "ADMIN_DISABLED",
        },
        { status: 403 },
      );
    }

    const body = await req.json();
    const validation = validateDealConfiguration({
      title: body.title ?? found.deal.title,
      roomScope: body.roomScope ?? found.deal.roomScope,
      applicableRoomIds: body.applicableRoomIds ?? found.deal.applicableRoomIds,
      discountType: body.discountType ?? found.deal.discountType,
      discountValue: body.discountValue ?? found.deal.discountValue,
      paidNights:
        body.paidNights !== undefined
          ? body.paidNights
          : found.deal.freeNightConfig?.paidNights,
      freeNights:
        body.freeNights !== undefined
          ? body.freeNights
          : found.deal.freeNightConfig?.freeNights,
      applicationMode:
        body.applicationMode !== undefined
          ? body.applicationMode
          : found.deal.freeNightConfig?.applicationMode,
      bookingStartDate: body.bookingStartDate ?? found.deal.bookingStartDate,
      bookingEndDate: body.bookingEndDate ?? found.deal.bookingEndDate,
      stayStartDate: body.stayStartDate ?? found.deal.stayStartDate,
      stayEndDate: body.stayEndDate ?? found.deal.stayEndDate,
      minimumNights:
        body.minimumNights !== undefined ? body.minimumNights : found.deal.minimumNights,
      applicableDays: body.applicableDays ?? found.deal.applicableDays,
      maximumBookings:
        body.maximumBookings !== undefined ? body.maximumBookings : found.deal.maximumBookings,
      description: body.description !== undefined ? body.description : found.deal.description,
      additionalTerms:
        body.additionalTerms !== undefined ? body.additionalTerms : found.deal.additionalTerms,
      property: found.authProp.property,
    });

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    let nextPublicationStatus = found.deal.publicationStatus;
    let publishedAt = found.deal.publishedAt || null;
    if (body.action === "publish") {
      if (!isPropertyApprovedAndLive(found.authProp.property, found.authProp.source)) {
        return NextResponse.json(
          {
            error:
              "This property is not approved and published yet. Save as draft until property approval.",
            code: "PROPERTY_NOT_APPROVED",
          },
          { status: 409 },
        );
      }
      nextPublicationStatus = "published";
      publishedAt = publishedAt || new Date();
    } else if (body.action === "draft") {
      nextPublicationStatus = "draft";
    }

    // The owner explicitly chose "publish" — confirm it every time, even when
    // the deal was already live (its terms may have just changed).
    const publishRequested = body.action === "publish";

    const now = new Date();
    await db.collection(DEALS_COLLECTION).updateOne(
      { _id: found.deal._id },
      {
        $set: {
          ...validation.data,
          publicationStatus: nextPublicationStatus,
          publishedAt,
          updatedAt: now,
        },
        $inc: { version: 1 },
      },
    );

    const updated = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: found.deal._id });

    if (updated && publishRequested) {
      try {
        await emitDealPublished({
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
        console.error("[Owner Deal PATCH] Owner notification emit failed:", notifyErr);
      }
    }

    revalidatePublicDealsCaches(
      String(found.deal.propertyId),
      found.authProp.summary.type,
    );

    return NextResponse.json({
      success: true,
      deal: updated ? serializeOwnerDeal(updated, found.authProp.summary) : null,
    });
  } catch (error: any) {
    console.error("[Owner Deal PATCH] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update deal" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const db = await getDb();
    const found = await findAuthorizedDeal(db, authResult.owner, id);
    if (!found) {
      return NextResponse.json(
        { error: "Deal not found or access denied." },
        { status: 404 },
      );
    }

    // Never permanently delete historical/published deals or deals with bookings
    const hasBookings = await db.collection("bookings").findOne({
      $or: [{ "dealSnapshot.dealId": id }, { dealId: id }],
    });

    if (hasBookings || found.deal.publicationStatus !== "draft") {
      return NextResponse.json(
        {
          error:
            "Only unpublished draft deals without bookings can be deleted. Pause or cancel active/scheduled deals instead.",
        },
        { status: 409 },
      );
    }

    await db.collection(DEALS_COLLECTION).deleteOne({ _id: found.deal._id });

    return NextResponse.json({ success: true });
  } catch (error: any) {
    console.error("[Owner Deal DELETE] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete deal" },
      { status: 500 },
    );
  }
}
