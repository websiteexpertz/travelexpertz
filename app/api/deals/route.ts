/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import {
  DEALS_COLLECTION,
  calculateDiscountedNightRate,
  computeDealStatus,
  ensureDealIndexes,
  getPropertyRooms,
  getTodayIstDateString,
  isPropertyApprovedAndLive,
  type DealDocument,
} from "@/lib/services/deals";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = await getDb();
    await ensureDealIndexes(db);

    const { searchParams } = new URL(req.url);
    const categoryFilter = (searchParams.get("category") || "all").toLowerCase();
    const locationFilter = (searchParams.get("location") || "").trim().toLowerCase();
    const propertyIdFilter = (searchParams.get("propertyId") || "").trim();

    const now = new Date();
    const todayIst = getTodayIstDateString(now);

    const query: Record<string, unknown> = {
      publicationStatus: "published",
      approvalStatus: "approved",
      adminDisabled: { $ne: true },
      bookingStartAt: { $lte: now },
      bookingEndAt: { $gte: now },
      stayEndDate: { $gte: todayIst },
    };

    if (categoryFilter === "hotel" || categoryFilter === "homestay") {
      query.propertyType = categoryFilter;
    }

    if (propertyIdFilter && ObjectId.isValid(propertyIdFilter)) {
      query.$or = [
        { propertyId: new ObjectId(propertyIdFilter) },
        { propertyId: propertyIdFilter },
      ];
    }

    const rawDeals = await db
      .collection<DealDocument>(DEALS_COLLECTION)
      .find(query)
      .sort({ updatedAt: -1, createdAt: -1 })
      .toArray();

    const publicDeals: any[] = [];

    // Cache property lookups
    const propertyCache = new Map<string, { prop: any; source: string } | null>();

    for (const deal of rawDeals) {
      if (computeDealStatus(deal, now) !== "active") continue;
      if (
        deal.maximumBookings != null &&
        Number(deal.usedBookings || 0) >= Number(deal.maximumBookings)
      ) {
        continue;
      }

      const propIdStr = String(deal.propertyId);
      let cached = propertyCache.get(propIdStr);
      if (cached === undefined) {
        let foundProp: any = null;
        let foundSource = deal.propertySource || "ownerproperties";
        const objId = ObjectId.isValid(propIdStr) ? new ObjectId(propIdStr) : null;
        const order: Array<"ownerproperties" | "hotels" | "homestays"> = [
          deal.propertySource || "ownerproperties",
          "ownerproperties",
          "hotels",
          "homestays",
        ];
        for (const col of Array.from(new Set(order))) {
          foundProp =
            (objId ? await db.collection(col).findOne({ _id: objId }) : null) ||
            (await db.collection(col).findOne({ _id: propIdStr as any }));
          if (foundProp) {
            foundSource = col;
            break;
          }
        }
        cached = foundProp ? { prop: foundProp, source: foundSource } : null;
        propertyCache.set(propIdStr, cached);
      }

      if (!cached || !isPropertyApprovedAndLive(cached.prop, cached.source)) {
        continue;
      }

      const prop = cached.prop;
      const rooms = getPropertyRooms(prop);
      if (rooms.length === 0) continue;

      const eligibleRooms =
        deal.roomScope === "selected"
          ? rooms.filter((r) => (deal.applicableRoomIds || []).map(String).includes(r.id))
          : rooms;

      if (eligibleRooms.length === 0) continue;

      const startingRoom = eligibleRooms.reduce(
        (min, r) => (r.price < min.price ? r : min),
        eligibleRooms[0],
      );

      let originalPrice = startingRoom.price;
      let discountedPrice = startingRoom.price;
      let savings = 0;
      let badgeText = "";
      let offerHeadline = deal.title;

      if (deal.discountType === "free_night" && deal.freeNightConfig) {
        const { paidNights, freeNights, minimumEligibleStay } = deal.freeNightConfig;
        originalPrice = startingRoom.price * minimumEligibleStay;
        discountedPrice = startingRoom.price * paidNights;
        savings = startingRoom.price * freeNights;
        badgeText = `${freeNights} ${freeNights === 1 ? "NIGHT" : "NIGHTS"} FREE`;
        offerHeadline = `Book ${paidNights} ${paidNights === 1 ? "Night" : "Nights"}, Get ${freeNights} Free`;
      } else {
        const calc = calculateDiscountedNightRate(
          startingRoom.price,
          deal.discountType,
          deal.discountValue,
        );
        discountedPrice = calc.discountedRate;
        savings = calc.savings;
        if (savings <= 0) continue;
        badgeText =
          deal.discountType === "percentage"
            ? `${Math.round(deal.discountValue)}% OFF`
            : `₹${Math.round(deal.discountValue).toLocaleString("en-IN")} OFF`;
      }

      const propName = String(
        prop.name || prop.propertyName || prop.hotelName || prop.title || "Property",
      );
      const city = String(prop.city || "").trim();
      const state = String(prop.state || "").trim();
      const location =
        String(prop.location || "").trim() ||
        [city, state].filter(Boolean).join(", ") ||
        String(prop.address || "").trim();

      if (
        locationFilter &&
        !location.toLowerCase().includes(locationFilter) &&
        !city.toLowerCase().includes(locationFilter) &&
        !state.toLowerCase().includes(locationFilter)
      ) {
        continue;
      }

      const image = String(prop.image || prop.images?.[0] || "");

      publicDeals.push({
        _id: String(deal._id),
        dealId: String(deal._id),
        propertyId: propIdStr,
        propertyType: deal.propertyType,
        propertyName: propName,
        location,
        city,
        state,
        image,
        title: deal.title,
        offerHeadline,
        description: deal.description || "",
        additionalTerms: deal.additionalTerms || "",
        roomScope: deal.roomScope,
        applicableRoomIds: (deal.applicableRoomIds || []).map(String),
        applicableRoomNames: eligibleRooms.map((r) => r.name),
        discountType: deal.discountType,
        discountValue: deal.discountValue,
        discountUnit: deal.discountUnit,
        freeNightConfig: deal.freeNightConfig || null,
        badgeText,
        originalPrice,
        discountedPrice,
        savingsAmount: savings,
        nightlyRoomRate: startingRoom.price,
        bookingStartDate: deal.bookingStartDate,
        bookingEndDate: deal.bookingEndDate,
        stayStartDate: deal.stayStartDate,
        stayEndDate: deal.stayEndDate,
        minimumNights: deal.minimumNights ?? null,
        applicableDays: deal.applicableDays || "all",
      });
    }

    return NextResponse.json(
      { success: true, deals: publicDeals },
      {
        headers: {
          "Cache-Control": "no-store, must-revalidate",
        },
      },
    );
  } catch (error: any) {
    console.error("[Public Deals GET] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load deals" },
      { status: 500 },
    );
  }
}
