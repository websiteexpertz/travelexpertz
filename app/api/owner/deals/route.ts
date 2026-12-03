/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  DEALS_COLLECTION,
  computeDealStatus,
  ensureDealIndexes,
  isPropertyApprovedAndLive,
  revalidatePublicDealsCaches,
  validateDealConfiguration,
  type DealDocument,
} from "@/lib/services/deals";
import {
  findAllOwnerProperties,
  findAuthorizedOwnerPropertyById,
  serializeOwnerDeal,
} from "@/lib/services/owner-deals-helpers";
import { emitDealCreated, emitDealPublished } from "@/lib/owner-notifications/integrations";
import { scheduleDealExpiryReminders } from "@/lib/owner-notifications/scheduler";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const { owner } = authResult;
    const db = await getDb();
    await ensureDealIndexes(db);

    const properties = await findAllOwnerProperties(db, owner);
    const propertyMap = new Map(properties.map((p) => [p._id, p]));

    const canonicalIds = owner.canonicalOwnerIds;
    const canonicalIdStrings = canonicalIds.map((id) => String(id));
    const propertyObjectIds = properties
      .filter((p) => ObjectId.isValid(p._id))
      .map((p) => new ObjectId(p._id));
    const propertyIdStrings = properties.map((p) => p._id);

    const rawDeals = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .find({
        $or: [
          { ownerId: { $in: canonicalIds } },
          { ownerId: { $in: canonicalIdStrings } },
          ...(propertyObjectIds.length > 0
            ? [{ propertyId: { $in: propertyObjectIds } }, { propertyId: { $in: propertyIdStrings } }]
            : []),
        ],
      })
      .sort({ updatedAt: -1, createdAt: -1 })
      .toArray();

    // Ensure strict ownership: only deals belonging to this owner's properties
    const ownedDealDocs = rawDeals.filter(
      (d) =>
        canonicalIdStrings.includes(String(d.ownerId)) ||
        propertyMap.has(String(d.propertyId)),
    );

    const now = new Date();
    const serializedDeals = ownedDealDocs.map((d) =>
      serializeOwnerDeal(d, propertyMap.get(String(d.propertyId)) || null),
    );

    let activeCount = 0;
    let scheduledCount = 0;
    let expiredCount = 0;
    let pausedCount = 0;
    let draftCount = 0;

    for (const d of ownedDealDocs) {
      const s = computeDealStatus(d, now);
      if (s === "active") activeCount++;
      else if (s === "scheduled") scheduledCount++;
      else if (s === "expired") expiredCount++;
      else if (s === "paused") pausedCount++;
      else if (s === "draft") draftCount++;
    }

    // Attach current best deal summary to each property
    const enrichedProperties = properties.map((prop) => {
      const propDeals = serializedDeals.filter((d) => d.propertyId === prop._id);
      const activeDeal = propDeals.find((d) => d.computedStatus === "active") || null;
      const scheduledDeal = propDeals.find((d) => d.computedStatus === "scheduled") || null;
      const pausedDeal = propDeals.find((d) => d.computedStatus === "paused") || null;
      const draftDeal = propDeals.find((d) => d.computedStatus === "draft") || null;
      const primaryDeal = activeDeal || scheduledDeal || pausedDeal || draftDeal || propDeals[0] || null;

      return {
        ...prop,
        dealsCount: propDeals.length,
        activeDeal,
        scheduledDeal,
        primaryDeal,
      };
    });

    return NextResponse.json({
      success: true,
      stats: {
        totalProperties: properties.length,
        activeDeals: activeCount,
        scheduledDeals: scheduledCount,
        expiredDeals: expiredCount,
        pausedDeals: pausedCount,
        draftDeals: draftCount,
      },
      properties: enrichedProperties,
      deals: serializedDeals,
    });
  } catch (error: any) {
    console.error("[Owner Deals GET] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load deals" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 },
      );
    }

    const { owner } = authResult;
    const body = await req.json();
    const propertyId = String(body.propertyId || "").trim();

    if (!propertyId || !ObjectId.isValid(propertyId)) {
      return NextResponse.json({ error: "Valid propertyId is required." }, { status: 400 });
    }

    const db = await getDb();
    await ensureDealIndexes(db);

    const authProp = await findAuthorizedOwnerPropertyById(db, owner, propertyId);
    if (!authProp) {
      return NextResponse.json(
        { error: "Property not found or you do not have permission to manage deals for it." },
        { status: 403 },
      );
    }

    const validation = validateDealConfiguration({
      title: body.title,
      roomScope: body.roomScope,
      applicableRoomIds: body.applicableRoomIds,
      discountType: body.discountType,
      discountValue: body.discountValue,
      paidNights: body.paidNights,
      freeNights: body.freeNights,
      applicationMode: body.applicationMode,
      bookingStartDate: body.bookingStartDate,
      bookingEndDate: body.bookingEndDate,
      stayStartDate: body.stayStartDate,
      stayEndDate: body.stayEndDate,
      minimumNights: body.minimumNights,
      applicableDays: body.applicableDays,
      maximumBookings: body.maximumBookings,
      description: body.description,
      additionalTerms: body.additionalTerms,
      property: authProp.property,
    });

    if (!validation.ok) {
      return NextResponse.json({ error: validation.error }, { status: 400 });
    }

    const intent = body.action === "publish" ? "publish" : "draft";

    if (
      intent === "publish" &&
      !isPropertyApprovedAndLive(authProp.property, authProp.source)
    ) {
      return NextResponse.json(
        {
          error:
            "This property is not approved and published yet. You can save this deal as a draft now and publish it once the property is approved.",
          code: "PROPERTY_NOT_APPROVED",
        },
        { status: 409 },
      );
    }

    const now = new Date();
    const doc: Omit<DealDocument, "_id"> = {
      propertyId: new ObjectId(propertyId),
      propertySource: authProp.source,
      propertyType: authProp.summary.type,
      ownerId: new ObjectId(owner.id),
      ...validation.data,
      usedBookings: 0,
      publicationStatus: intent === "publish" ? "published" : "draft",
      approvalStatus: "approved",
      adminDisabled: false,
      version: 1,
      createdAt: now,
      updatedAt: now,
      publishedAt: intent === "publish" ? now : null,
      pausedAt: null,
    };

    const insertResult = await db.collection(DEALS_COLLECTION).insertOne(doc);
    const created = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .findOne({ _id: insertResult.insertedId });

    if (created) {
      try {
        const dealId = String(created._id);
        const dealInfo = {
          ownerId: String(created.ownerId),
          dealId,
          propertyId: String(created.propertyId),
          dealName: created.title,
          discountType: created.discountType,
          discountValue: String(created.discountValue),
        };
        await emitDealCreated(dealInfo);
        if (created.publicationStatus === "published") {
          await emitDealPublished({
            ownerId: dealInfo.ownerId,
            dealId,
            propertyId: dealInfo.propertyId,
            dealName: created.title,
          });
          await scheduleDealExpiryReminders({
            ownerId: dealInfo.ownerId,
            dealId,
            propertyId: dealInfo.propertyId,
            bookingEndAt: created.bookingEndAt,
            payload: {
              dealName: created.title,
              dealReference: dealId,
              status: "Published",
            },
          });
        }
      } catch (notifyErr) {
        console.error("[Owner Deals POST] Owner notification emit failed:", notifyErr);
      }
    }

    if (intent === "publish") {
      revalidatePublicDealsCaches(propertyId, authProp.summary.type);
    }

    return NextResponse.json(
      {
        success: true,
        deal: created ? serializeOwnerDeal(created, authProp.summary) : null,
      },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("[Owner Deals POST] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to create deal" },
      { status: 500 },
    );
  }
}
