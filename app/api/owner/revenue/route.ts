import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  calculateBookingFinancials,
  aggregateFinancialMetrics,
  buildRevenueChartBuckets,
  buildPropertyWiseRevenue,
} from "@/lib/services/financial-calculator";

export const dynamic = "force-dynamic";

function getIstDateRange(rangeType: string, customStart?: string, customEnd?: string) {
  const now = new Date();
  // Get date in Asia/Kolkata
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const todayStr = formatter.format(now);
  const [year, month, day] = todayStr.split("-").map(Number);

  const startOfToday = new Date(year, month - 1, day, 0, 0, 0, 0);
  const endOfToday = new Date(year, month - 1, day, 23, 59, 59, 999);

  let startDate = new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000);
  let endDate = endOfToday;
  let bucketType: "hour" | "day" | "month" = "day";

  switch (rangeType) {
    case "today":
      startDate = startOfToday;
      endDate = endOfToday;
      bucketType = "hour";
      break;
    case "yesterday": {
      startDate = new Date(startOfToday.getTime() - 24 * 60 * 60 * 1000);
      endDate = new Date(startOfToday.getTime() - 1);
      bucketType = "hour";
      break;
    }
    case "last7d":
      startDate = new Date(startOfToday.getTime() - 6 * 24 * 60 * 60 * 1000);
      endDate = endOfToday;
      bucketType = "day";
      break;
    case "last30d":
      startDate = new Date(startOfToday.getTime() - 29 * 24 * 60 * 60 * 1000);
      endDate = endOfToday;
      bucketType = "day";
      break;
    case "thisMonth":
      startDate = new Date(year, month - 1, 1, 0, 0, 0, 0);
      endDate = endOfToday;
      bucketType = "day";
      break;
    case "lastMonth":
      startDate = new Date(year, month - 2, 1, 0, 0, 0, 0);
      endDate = new Date(year, month - 1, 0, 23, 59, 59, 999);
      bucketType = "day";
      break;
    case "last6m":
      startDate = new Date(year, month - 6, 1, 0, 0, 0, 0);
      endDate = endOfToday;
      bucketType = "month";
      break;
    case "custom":
      if (customStart) startDate = new Date(customStart);
      if (customEnd) {
        endDate = new Date(customEnd);
        endDate.setHours(23, 59, 59, 999);
      }
      const daysDiff = Math.ceil((endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000));
      if (daysDiff <= 2) bucketType = "hour";
      else if (daysDiff <= 62) bucketType = "day";
      else bucketType = "month";
      break;
  }

  return { startDate, endDate, bucketType, label: rangeType };
}

/**
 * GET /api/owner/revenue
 * Provides aggregated financial KPIs, interactive revenue charts, payment breakdowns,
 * and property-wise revenue performance for property owners.
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(request);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const db = await getDb();
    const bookingsCol = db.collection("bookings");
    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");
    const settlementsCol = db.collection("owner_settlements");

    // 1. Discover all properties belonging to this owner
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    const [ownerProps, ownedHotels, ownedHomestays] = await Promise.all([
      ownerPropertiesCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1, propertyName: 1, type: 1, propertyType: 1 })
        .toArray(),
      hotelsCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1, hotelName: 1, type: 1 })
        .toArray(),
      homestaysCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1, title: 1, type: 1 })
        .toArray(),
    ]);

    const propertyIdSet = new Set<string>();
    const propertyList: Array<{ _id: string; name: string; type: string }> = [];

    const addProp = (
      doc: {
        _id?: ObjectId | string | unknown;
        name?: string;
        propertyName?: string;
        hotelName?: string;
        title?: string;
        type?: string;
        propertyType?: string;
      },
      fallbackType: string
    ) => {
      const idStr = String(doc._id);
      if (!propertyIdSet.has(idStr)) {
        propertyIdSet.add(idStr);
        propertyList.push({
          _id: idStr,
          name: doc.name || doc.propertyName || doc.hotelName || doc.title || "Property",
          type: doc.type || doc.propertyType || fallbackType,
        });
      }
    };

    ownerProps.forEach((p) => addProp(p, "property"));
    ownedHotels.forEach((p) => addProp(p, "hotel"));
    ownedHomestays.forEach((p) => addProp(p, "homestay"));

    const propertyObjectIds = Array.from(propertyIdSet)
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const propertyIdStrings = Array.from(propertyIdSet);

    // 2. Parse Query Filters
    const { searchParams } = new URL(request.url);
    const rangeParam = (searchParams.get("range") || "last30d").trim();
    const customStart = searchParams.get("startDate") || undefined;
    const customEnd = searchParams.get("endDate") || undefined;
    const propertyIdParam = (searchParams.get("propertyId") || "all").trim();

    const { startDate, endDate, bucketType } = getIstDateRange(rangeParam, customStart, customEnd);

    // 3. Build Base Owner Authorization Criteria
    const ownerCriteria: Array<Record<string, unknown>> = [
      { ownerId: { $in: canonicalOwnerIds } },
      { ownerId: { $in: canonicalOwnerIdStrings } },
    ];

    if (propertyObjectIds.length > 0) {
      ownerCriteria.push({ propertyId: { $in: propertyObjectIds } });
      ownerCriteria.push({ propertyId: { $in: propertyIdStrings } });
      ownerCriteria.push({ hotelId: { $in: propertyObjectIds } });
      ownerCriteria.push({ homestayId: { $in: propertyObjectIds } });
      ownerCriteria.push({ hotelId: { $in: propertyIdStrings } });
      ownerCriteria.push({ homestayId: { $in: propertyIdStrings } });
    }

    const queryConditions: Array<Record<string, unknown>> = [{ $or: ownerCriteria }];

    // Property Scope Filter
    if (propertyIdParam !== "all") {
      const propCondition = ObjectId.isValid(propertyIdParam)
        ? {
            $or: [
              { propertyId: new ObjectId(propertyIdParam) },
              { propertyId: propertyIdParam },
              { hotelId: new ObjectId(propertyIdParam) },
              { homestayId: new ObjectId(propertyIdParam) },
              { hotelId: propertyIdParam },
              { homestayId: propertyIdParam },
            ],
          }
        : {
            $or: [
              { propertyId: propertyIdParam },
              { hotelId: propertyIdParam },
              { homestayId: propertyIdParam },
            ],
          };
      queryConditions.push(propCondition);
    }

    // Date Range Condition (on createdAt or checkin)
    queryConditions.push({
      createdAt: {
        $gte: startDate,
        $lte: endDate,
      },
    });

    const finalQuery = queryConditions.length > 1 ? { $and: queryConditions } : queryConditions[0];

    // 4. Fetch matching bookings and owner settlements
    const [matchingBookings, ownerSettlements] = await Promise.all([
      bookingsCol
        .find(finalQuery)
        .sort({ createdAt: -1 })
        .toArray(),
      settlementsCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .sort({ settledAt: -1, createdAt: -1 })
        .toArray(),
    ]);

    // 5. Calculate Metrics using Shared Financial Service
    const kpis = aggregateFinancialMetrics(matchingBookings, ownerSettlements);
    const chartData = buildRevenueChartBuckets(matchingBookings, {
      startDate,
      endDate,
      bucketType,
    });
    const propertyBreakdown = buildPropertyWiseRevenue(
      matchingBookings,
      propertyIdParam === "all"
        ? propertyList
        : propertyList.filter((p) => p._id === propertyIdParam),
      ownerSettlements
    );

    // Booking counts categorization
    const totalBookings = matchingBookings.length;
    let fullyPaidCount = 0;
    let partiallyPaidCount = 0;
    let pendingOrFailedCount = 0;
    let cancelledCount = 0;

    for (const b of matchingBookings) {
      const fin = calculateBookingFinancials(b);
      if (fin.bookingStatus === "cancelled" || fin.bookingStatus === "rejected") {
        cancelledCount++;
      } else if (fin.paymentStatus === "paid") {
        fullyPaidCount++;
      } else if (fin.paymentStatus === "partially_paid") {
        partiallyPaidCount++;
      } else {
        pendingOrFailedCount++;
      }
    }

    const structuredKpis = {
      ...kpis,
      grossBookingValue: kpis.grossBookingValue,
      netOwnerEarnings: kpis.netOwnerEarnings,
      paymentsCollected: {
        gross: kpis.grossPaymentsCollected,
        net: kpis.netPaymentsCollected,
        onlineCashfree: kpis.onlinePayments,
        directProperty: kpis.propertyPayments,
        refundAmount: kpis.refunds,
        overpaymentAmount: kpis.totalOverpayments,
      },
      platformDeductions: {
        totalCommission: kpis.platformDeductions,
        pendingCommissionPayableToPlatform: matchingBookings.reduce(
          (sum, b) => sum + calculateBookingFinancials(b).pendingCommissionPayableToPlatform,
          0
        ),
      },
      settlements: {
        totalSettled: kpis.amountSettled,
        pendingLiability: kpis.pendingSettlements,
        settlementCount: ownerSettlements.length,
      },
      discrepancyBookingsCount: kpis.reconciliationDiscrepancies,
      bookingCounts: {
        total: totalBookings,
        fullyPaid: fullyPaidCount,
        partiallyPaid: partiallyPaidCount,
        pendingOrFailed: pendingOrFailedCount,
        cancelled: cancelledCount,
      },
    };

    // 6. Recent Financial Activity (Latest 6 bookings)
    const recentActivity = matchingBookings.slice(0, 6).map((b) => {
      const fin = calculateBookingFinancials(b);
      const propId = String(b.hotelId || b.homestayId || b.propertyId || "");
      const propertyName = propertyList.find((p) => p._id === propId)?.name || b.propertyName || "Property";
      return {
        id: fin.bookingId,
        bookingId: fin.bookingId,
        bookingReference: fin.bookingReference,
        propertyName,
        customerName: b.customerName || b.guestName || "Customer",
        guestName: b.guestName || b.customerName || "Customer",
        date: b.createdAt,
        type: fin.paymentOption === "commission" ? "Advance Payment" : "Booking Collection",
        amount: fin.grossBookingValue,
        channel: fin.propertyReceived > 0 ? "FRONT_DESK" : "CASHFREE",
        status: fin.paymentStatus.toUpperCase(),
        grossBookingValue: fin.grossBookingValue,
        netTotalReceived: fin.netTotalReceived,
        netOwnerEarnings: fin.netOwnerEarnings,
        paymentStatus: fin.paymentStatus,
        paymentOption: fin.paymentOption,
      };
    });

    const paymentBreakdown = {
      onlineCashfree: kpis.onlinePayments,
      directProperty: kpis.propertyPayments,
      refundAmount: kpis.refunds,
    };

    return NextResponse.json({
      success: true,
      filter: {
        range: rangeParam,
        propertyId: propertyIdParam,
        from: startDate.toISOString(),
        to: endDate.toISOString(),
      },
      filters: {
        range: rangeParam,
        startDate: startDate.toISOString(),
        endDate: endDate.toISOString(),
        bucketType,
        propertyId: propertyIdParam,
      },
      properties: propertyList.map((p) => ({ id: p._id, _id: p._id, name: p.name, type: p.type })),
      kpis: structuredKpis,
      chartData,
      paymentBreakdown,
      propertyBreakdown,
      recentActivity,
    });
  } catch (error: unknown) {
    console.error("[Owner Revenue API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to load revenue data";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
