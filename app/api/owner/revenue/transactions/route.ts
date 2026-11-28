import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { calculateBookingFinancials } from "@/lib/services/financial-calculator";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/revenue/transactions
 * Returns a paginated, searchable, and granular ledger of financial transactions
 * (Online Gateway payments, Front-Desk property collections, Platform Commissions, Refunds).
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

    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    // Discover properties
    const [ownerProps, ownedHotels, ownedHomestays] = await Promise.all([
      ownerPropertiesCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
      hotelsCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
      homestaysCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
    ]);

    const propertyMap = new Map<string, string>();
    const propertyIdSet = new Set<string>();

    const mapProp = (doc: { _id?: ObjectId | string | unknown; name?: string; propertyName?: string; hotelName?: string; title?: string }) => {
      const idStr = String(doc._id);
      propertyIdSet.add(idStr);
      propertyMap.set(idStr, doc.name || doc.propertyName || doc.hotelName || doc.title || "Property");
    };

    ownerProps.forEach(mapProp);
    ownedHotels.forEach(mapProp);
    ownedHomestays.forEach(mapProp);

    const propertyObjectIds = Array.from(propertyIdSet)
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const propertyIdStrings = Array.from(propertyIdSet);

    // Parse filters
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const propertyId = (searchParams.get("propertyId") || "all").trim();
    const type = (searchParams.get("type") || "ALL").toUpperCase();
    const channel = (searchParams.get("channel") || "ALL").toUpperCase();
    const status = (searchParams.get("status") || "ALL").toUpperCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "15", 10)));
    const skip = (page - 1) * limit;

    const ownerAuthCriteria: Array<Record<string, unknown>> = [
      { ownerId: { $in: canonicalOwnerIds } },
      { ownerId: { $in: canonicalOwnerIdStrings } },
    ];

    if (propertyObjectIds.length > 0) {
      ownerAuthCriteria.push({ propertyId: { $in: propertyObjectIds } });
      ownerAuthCriteria.push({ propertyId: { $in: propertyIdStrings } });
      ownerAuthCriteria.push({ hotelId: { $in: propertyObjectIds } });
      ownerAuthCriteria.push({ homestayId: { $in: propertyObjectIds } });
      ownerAuthCriteria.push({ hotelId: { $in: propertyIdStrings } });
      ownerAuthCriteria.push({ homestayId: { $in: propertyIdStrings } });
    }

    const queryConditions: Array<Record<string, unknown>> = [{ $or: ownerAuthCriteria }];

    if (propertyId !== "all") {
      const propCondition = ObjectId.isValid(propertyId)
        ? {
            $or: [
              { propertyId: new ObjectId(propertyId) },
              { propertyId: propertyId },
              { hotelId: new ObjectId(propertyId) },
              { homestayId: new ObjectId(propertyId) },
              { hotelId: propertyId },
              { homestayId: propertyId },
            ],
          }
        : {
            $or: [
              { propertyId },
              { hotelId: propertyId },
              { homestayId: propertyId },
            ],
          };
      queryConditions.push(propCondition);
    }

    if (search) {
      const sRegex = new RegExp(search, "i");
      queryConditions.push({
        $or: [
          { bookingReference: sRegex },
          { customerName: sRegex },
          { guestName: sRegex },
          { cashfreeOrderId: sRegex },
          { paymentId: sRegex },
        ],
      });
    }

    const finalQuery = queryConditions.length > 1 ? { $and: queryConditions } : queryConditions[0];

    const rawBookings = await bookingsCol
      .find(finalQuery)
      .sort({ createdAt: -1 })
      .toArray();

    // Expand bookings into individual granular transactions
    interface StandardTransaction {
      id: string;
      bookingId: string;
      bookingReference: string;
      propertyId: string;
      propertyName: string;
      customerName: string;
      date: string;
      type: "COLLECTION" | "COMMISSION" | "REFUND" | "SETTLEMENT";
      channel: string;
      paymentMethod: string;
      gatewayReference: string;
      recipient: "YATRA_EXPERTZ" | "PROPERTY_OWNER";
      grossAmount: number;
      platformDeduction: number;
      netAmount: number;
      status: "VERIFIED" | "RECORDED_AT_PROPERTY" | "PENDING" | "REFUNDED" | "FAILED";
      notes?: string;
    }

    const allTxns: StandardTransaction[] = [];

    for (const b of rawBookings) {
      const fin = calculateBookingFinancials(b);
      const propId = String(b.hotelId || b.homestayId || b.propertyId || "");
      const propertyName = propertyMap.get(propId) || b.propertyName || "Property";
      const customerName = b.customerName || b.guestName || "Guest";

      let hasGranular = false;

      // 1. Cashfree Online Payments
      if (Array.isArray(b.cashfreePayments) && b.cashfreePayments.length > 0) {
        hasGranular = true;
        for (const cf of b.cashfreePayments) {
          const amount = Number(cf.amount || 0);
          if (amount <= 0) continue;
          allTxns.push({
            id: cf.paymentId || cf.orderId || `CF-${String(b._id).slice(-8)}`,
            bookingId: String(b._id),
            bookingReference: fin.bookingReference,
            propertyId: propId,
            propertyName,
            customerName,
            date: cf.paidAt || b.createdAt || new Date().toISOString(),
            type: "COLLECTION",
            channel: "CASHFREE",
            paymentMethod: cf.paymentMethod || "UPI/Card",
            gatewayReference: cf.paymentId || cf.orderId || "CASHFREE_GATEWAY",
            recipient: "YATRA_EXPERTZ",
            grossAmount: amount,
            platformDeduction: fin.platformCommission,
            netAmount: Math.max(0, amount - fin.platformCommission),
            status: cf.status === "SUCCESS" ? "VERIFIED" : "FAILED",
            notes: "Online Payment via Cashfree Gateway",
          });
        }
      }

      // 2. Property Front-Desk Payments
      const propPayments = Array.isArray(b.propertyPayments)
        ? b.propertyPayments
        : Array.isArray(b.paymentsRecordedAtProperty)
        ? b.paymentsRecordedAtProperty
        : [];

      if (propPayments.length > 0) {
        hasGranular = true;
        for (const pp of propPayments) {
          const amount = Number(pp.amount || 0);
          if (amount <= 0) continue;
          const method = (pp.paymentMethod || "CASH").toUpperCase();
          const channelName = method.includes("UPI") ? "FRONT_DESK_UPI" : "FRONT_DESK_CASH";
          allTxns.push({
            id: pp.id || `PROP-${String(b._id).slice(-8)}-${allTxns.length}`,
            bookingId: String(b._id),
            bookingReference: fin.bookingReference,
            propertyId: propId,
            propertyName,
            customerName,
            date: pp.collectedAt || b.createdAt || new Date().toISOString(),
            type: "COLLECTION",
            channel: channelName,
            paymentMethod: method,
            gatewayReference: pp.reference || "FRONT_DESK_RECEIPT",
            recipient: "PROPERTY_OWNER",
            grossAmount: amount,
            platformDeduction: 0,
            netAmount: amount,
            status: "RECORDED_AT_PROPERTY",
            notes: `Recorded at Property by ${pp.recordedBy || "Host"}`,
          });
        }
      }

      // 3. Refunds
      if (Array.isArray(b.refunds) && b.refunds.length > 0) {
        hasGranular = true;
        for (const ref of b.refunds) {
          const amount = Number(ref.amount || 0);
          if (amount <= 0) continue;
          allTxns.push({
            id: ref.refundId || `REF-${String(b._id).slice(-8)}`,
            bookingId: String(b._id),
            bookingReference: fin.bookingReference,
            propertyId: propId,
            propertyName,
            customerName,
            date: ref.processedAt || b.createdAt || new Date().toISOString(),
            type: "REFUND",
            channel: "CASHFREE",
            paymentMethod: "GATEWAY_REFUND",
            gatewayReference: ref.refundId || "REFUND_PROCESSED",
            recipient: "PROPERTY_OWNER",
            grossAmount: amount,
            platformDeduction: 0,
            netAmount: -amount,
            status: "REFUNDED",
            notes: ref.reason || "Customer Refund",
          });
        }
      }

      // Fallback if no granular payments array exists
      if (!hasGranular) {
        const isOnline = fin.onlineReceived > 0 || b.paymentStatus === "paid";
        const gross = fin.grossTotalReceived > 0 ? fin.grossTotalReceived : fin.grossBookingValue;
        allTxns.push({
          id: b.paymentId || b.cashfreeOrderId || `TX-${String(b._id).slice(-8).toUpperCase()}`,
          bookingId: String(b._id),
          bookingReference: fin.bookingReference,
          propertyId: propId,
          propertyName,
          customerName,
          date: b.paidAt || b.createdAt || new Date().toISOString(),
          type: "COLLECTION",
          channel: isOnline ? "CASHFREE" : "FRONT_DESK_CASH",
          paymentMethod: b.paymentMethod || (isOnline ? "Online Gateway" : "Cash"),
          gatewayReference: b.paymentId || b.cashfreeOrderId || "INTERNAL_LEDGER",
          recipient: isOnline ? "YATRA_EXPERTZ" : "PROPERTY_OWNER",
          grossAmount: gross,
          platformDeduction: fin.platformCommission,
          netAmount: fin.netOwnerEarnings,
          status: isOnline ? "VERIFIED" : "RECORDED_AT_PROPERTY",
          notes: "Primary Booking Transaction",
        });
      }
    }

    // Apply In-Memory Filters for Granular Transactions
    let filteredTxns = allTxns;

    if (type !== "ALL") {
      filteredTxns = filteredTxns.filter((t) => t.type === type);
    }

    if (channel !== "ALL") {
      filteredTxns = filteredTxns.filter((t) => t.channel === channel);
    }

    if (status !== "ALL") {
      filteredTxns = filteredTxns.filter((t) => t.status === status);
    }

    const total = filteredTxns.length;
    const paginated = filteredTxns.slice(skip, skip + limit);

    return NextResponse.json({
      success: true,
      transactions: paginated,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Revenue Transactions API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to load transactions";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
