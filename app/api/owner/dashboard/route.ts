import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  calculateBookingFinancials,
  aggregateFinancialMetrics,
} from "@/lib/services/financial-calculator";

export const dynamic = "force-dynamic";

function getIstDateString(date: Date = new Date()): string {
  // Format YYYY-MM-DD in Asia/Kolkata
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function parseDateOnly(dateVal: unknown): string | null {
  if (!dateVal) return null;
  if (typeof dateVal === "string") {
    // If string like "2026-11-27" or ISO string
    if (dateVal.includes("T")) {
      return dateVal.split("T")[0];
    }
    return dateVal.substring(0, 10);
  }
  if (dateVal instanceof Date) {
    return dateVal.toISOString().split("T")[0];
  }
  return null;
}

export async function GET(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const db = await getDb();

    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");
    const bookingsCol = db.collection("bookings");
    const notificationsCol = db.collection("owner_notifications");
    const settlementsCol = db.collection("owner_settlements");

    const canonicalIds = owner.canonicalOwnerIds;

    // 1. Fetch properties across ownerproperties, hotels, homestays
    const [ownerProps, linkedHotels, linkedHomestays] = await Promise.all([
      ownerPropertiesCol
        .find({ ownerId: { $in: canonicalIds } })
        .sort({ createdAt: -1 })
        .toArray(),
      hotelsCol
        .find({ ownerId: { $in: canonicalIds } })
        .project({ _id: 1, name: 1, hotelName: 1, city: 1, price: 1, images: 1, image: 1 })
        .toArray(),
      homestaysCol
        .find({ ownerId: { $in: canonicalIds } })
        .project({ _id: 1, name: 1, propertyName: 1, city: 1, price: 1, images: 1, image: 1 })
        .toArray(),
    ]);

    // Build unique property map for fast lookups
    const propertyMap = new Map<string, { name: string; type: string; city: string; image: string }>();
    const allPropertyObjectIds: ObjectId[] = [];

    ownerProps.forEach((p) => {
      allPropertyObjectIds.push(p._id);
      propertyMap.set(p._id.toString(), {
        name: p.name || p.title || "Unnamed Property",
        type: p.propertyType || "hotel",
        city: p.city || "",
        image: p.images?.[0] || p.image || "",
      });
    });

    linkedHotels.forEach((h) => {
      if (!propertyMap.has(h._id.toString())) {
        allPropertyObjectIds.push(h._id);
        propertyMap.set(h._id.toString(), {
          name: h.name || h.hotelName || "Hotel",
          type: "hotel",
          city: h.city || "",
          image: h.images?.[0] || h.image || "",
        });
      }
    });

    linkedHomestays.forEach((hs) => {
      if (!propertyMap.has(hs._id.toString())) {
        allPropertyObjectIds.push(hs._id);
        propertyMap.set(hs._id.toString(), {
          name: hs.name || hs.propertyName || "Homestay",
          type: "homestay",
          city: hs.city || "",
          image: hs.images?.[0] || hs.image || "",
        });
      }
    });

    // Property KPIs
    let approvedProps = 0;
    let pendingProps = 0;
    let rejectedProps = 0;

    ownerProps.forEach((p) => {
      const status = (p.status || "pending").toLowerCase();
      if (status === "approved") approvedProps++;
      else if (status === "rejected") rejectedProps++;
      else pendingProps++;
    });

    // Also count linked hotels/homestays as approved
    approvedProps += linkedHotels.length + linkedHomestays.length;
    const totalProperties = ownerProps.length + linkedHotels.length + linkedHomestays.length;

    // 2. Fetch bookings associated with owner or owner's properties
    const bookingQuery: Record<string, unknown> = {
      $or: [
        { ownerId: { $in: canonicalIds } },
        ...(allPropertyObjectIds.length > 0
          ? [
              { hotelId: { $in: allPropertyObjectIds } },
              { homestayId: { $in: allPropertyObjectIds } },
            ]
          : []),
      ],
    };

    const [bookings, ownerSettlements] = await Promise.all([
      bookingsCol
        .find(bookingQuery)
        .sort({ createdAt: -1 })
        .toArray(),
      settlementsCol
        .find({
          $or: [
            { ownerId: { $in: canonicalIds } },
            { ownerId: { $in: canonicalIds.map((cid) => String(cid)) } },
          ],
        })
        .toArray(),
    ]);

    const finMetrics = aggregateFinancialMetrics(bookings, ownerSettlements);

    // Booking KPIs and Revenue
    const totalBookings = bookings.length;
    let confirmedBookings = 0;
    let completedBookings = 0;
    let cancelledBookings = 0;
    let checkedInBookings = 0;
    let pendingBookings = 0;
    let totalVerifiedRevenue = 0;

    const todayStr = getIstDateString();

    const todayCheckinsList: Record<string, unknown>[] = [];
    const todayCheckoutsList: Record<string, unknown>[] = [];
    let inHouseCount = 0;

    bookings.forEach((b) => {
      const bStatus = (b.bookingStatus || "pending").toLowerCase();
      const sStatus = (b.stayStatus || "NOT_CHECKED_IN").toUpperCase();

      if (bStatus === "confirmed") confirmedBookings++;
      else if (bStatus === "completed") completedBookings++;
      else if (bStatus === "cancelled" || bStatus === "rejected") cancelledBookings++;
      else pendingBookings++;

      if (sStatus === "CHECKED_IN") checkedInBookings++;

      // Revenue: Unified financial calculator calculation
      const fin = calculateBookingFinancials(b);
      if (fin.isEligibleForEarnings) {
        totalVerifiedRevenue += fin.netTotalReceived;
      }

      // Check-in and Checkout dates for today
      const checkinDate = parseDateOnly(b.checkin);
      const checkoutDate = parseDateOnly(b.checkout);

      const propId = (b.hotelId || b.homestayId || b.propertyId)?.toString();
      const propInfo = propId ? propertyMap.get(propId) : null;
      const propName = propInfo?.name || b.propertyName || "Property";

      const miniBooking = {
        _id: b._id.toString(),
        bookingReference: b.bookingReference || `YE-${b._id.toString().slice(-6).toUpperCase()}`,
        guestName: b.guestName || "Guest",
        guestPhone: b.guestPhone || "",
        propertyName: propName,
        checkin: b.checkin,
        checkout: b.checkout,
        guests: b.guests || 1,
        totalPrice: Number(b.totalPrice || 0),
        paidAmount: Number(b.paidAmount ?? b.amountPaid ?? b.totalPrice ?? 0),
        bookingStatus: b.bookingStatus || "confirmed",
        stayStatus: b.stayStatus || "NOT_CHECKED_IN",
      };

      if (bStatus !== "cancelled") {
        if (checkinDate === todayStr) {
          todayCheckinsList.push(miniBooking);
        }
        if (checkoutDate === todayStr) {
          todayCheckoutsList.push(miniBooking);
        }
        if (
          checkinDate &&
          checkoutDate &&
          checkinDate <= todayStr &&
          checkoutDate >= todayStr &&
          sStatus !== "CHECKED_OUT"
        ) {
          inHouseCount++;
        }
      }
    });

    // 3. Time Series Chart Data (7 Days, 30 Days, 6 Months)
    // Build 7-day buckets
    const now = new Date();
    const range7d: Array<{ date: string; label: string; revenue: number; bookings: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dateKey = getIstDateString(d);
      const label = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        weekday: "short",
        day: "numeric",
      }).format(d);
      range7d.push({ date: dateKey, label, revenue: 0, bookings: 0 });
    }

    // Build 30-day buckets (daily)
    const range30d: Array<{ date: string; label: string; revenue: number; bookings: number }> = [];
    for (let i = 29; i >= 0; i--) {
      const d = new Date();
      d.setDate(now.getDate() - i);
      const dateKey = getIstDateString(d);
      const label = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        day: "numeric",
      }).format(d);
      range30d.push({ date: dateKey, label, revenue: 0, bookings: 0 });
    }

    // Build 6-month buckets
    const range6m: Array<{ month: string; label: string; revenue: number; bookings: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = new Intl.DateTimeFormat("en-IN", {
        timeZone: "Asia/Kolkata",
        month: "short",
        year: "numeric",
      }).format(d);
      range6m.push({ month: monthKey, label, revenue: 0, bookings: 0 });
    }

    // Map verified booking revenue and counts into chart buckets
    bookings.forEach((b) => {
      const bStatus = (b.bookingStatus || "pending").toLowerCase();
      if (bStatus === "cancelled" || bStatus === "rejected") return;

      const dateField = b.createdAt ? new Date(b.createdAt) : b.checkin ? new Date(b.checkin) : null;
      if (!dateField || isNaN(dateField.getTime())) return;

      const dateStr = getIstDateString(dateField);
      const monthStr = dateStr.substring(0, 7);
      const paid = Number(b.paidAmount ?? b.amountPaid ?? b.totalPrice ?? 0);

      // Check 7d
      const match7 = range7d.find((item) => item.date === dateStr);
      if (match7) {
        match7.revenue += paid;
        match7.bookings += 1;
      }

      // Check 30d
      const match30 = range30d.find((item) => item.date === dateStr);
      if (match30) {
        match30.revenue += paid;
        match30.bookings += 1;
      }

      // Check 6m
      const match6m = range6m.find((item) => item.month === monthStr);
      if (match6m) {
        match6m.revenue += paid;
        match6m.bookings += 1;
      }
    });

    // 4. Recent Bookings (Latest 8)
    const recentBookings = bookings.slice(0, 8).map((b) => {
      const propId = (b.hotelId || b.homestayId || b.propertyId)?.toString();
      const propInfo = propId ? propertyMap.get(propId) : null;

      return {
        _id: b._id.toString(),
        bookingReference: b.bookingReference || `YE-${b._id.toString().slice(-6).toUpperCase()}`,
        guestName: b.guestName || "Guest",
        guestEmail: b.guestEmail || "",
        guestPhone: b.guestPhone || "",
        propertyName: propInfo?.name || b.propertyName || "Property",
        propertyType: propInfo?.type || b.propertyType || "Hotel",
        checkin: b.checkin,
        checkout: b.checkout,
        nights: b.nights || 1,
        guests: b.guests || 1,
        totalPrice: Number(b.totalPrice || 0),
        paidAmount: Number(b.paidAmount ?? b.amountPaid ?? b.totalPrice ?? 0),
        outstandingAmount: Number(b.amountToPay ?? b.outstandingAmount ?? 0),
        bookingStatus: b.bookingStatus || "confirmed",
        stayStatus: b.stayStatus || "NOT_CHECKED_IN",
        billingStatus: b.billingStatus || "OPEN",
        createdAt: b.createdAt || new Date().toISOString(),
      };
    });

    // 5. Notifications count
    let unreadNotifications = 0;
    try {
      unreadNotifications = await notificationsCol.countDocuments({
        ownerId: { $in: canonicalIds },
        isRead: false,
      });
    } catch {
      // Notifications collection may be empty or unindexed
      unreadNotifications = 0;
    }

    // 6. Property Status Breakdown list
    const propertySummary = ownerProps.slice(0, 4).map((p) => ({
      _id: p._id.toString(),
      name: p.name || p.title || "Property",
      type: p.propertyType || "hotel",
      city: p.city || "",
      price: Number(p.price || 0),
      status: p.status || "pending",
      rejectionReason: p.rejectionReason,
      createdAt: p.createdAt || p.submittedAt,
    }));

    return NextResponse.json({
      success: true,
      owner: {
        id: owner.id,
        ownerName: owner.ownerName,
        businessName: owner.businessName,
        businessType: owner.businessType,
        email: owner.email,
        phone: owner.phone,
        profileImage: owner.profileImage,
        verified: owner.verified,
      },
      kpis: {
        totalProperties,
        approvedProperties: approvedProps,
        pendingProperties: pendingProps,
        rejectedProperties: rejectedProps,
        totalBookings,
        confirmedBookings,
        completedBookings,
        cancelledBookings,
        checkedInBookings,
        pendingBookings,
        totalRevenue: finMetrics.netPaymentsCollected,
        verifiedRevenue: totalVerifiedRevenue,
        netOwnerEarnings: finMetrics.netOwnerEarnings,
        amountSettled: finMetrics.amountSettled,
        pendingSettlements: {
          amount: finMetrics.pendingSettlements,
          status: finMetrics.pendingSettlements > 0 ? "pending" : "settled",
          label:
            finMetrics.pendingSettlements > 0
              ? "Eligible platform funds awaiting settlement payout"
              : "All eligible platform settlements up to date",
        },
      },
      revenueChart: {
        range7d,
        range30d,
        range6m,
      },
      todayActivity: {
        date: todayStr,
        checkinsCount: todayCheckinsList.length,
        checkoutsCount: todayCheckoutsList.length,
        inHouseCount,
        checkins: todayCheckinsList.slice(0, 5),
        checkouts: todayCheckoutsList.slice(0, 5),
      },
      recentBookings,
      unreadNotifications,
      propertySummary,
    });
  } catch (error: unknown) {
    console.error("[Owner Dashboard API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to load dashboard data";
    return NextResponse.json(
      { error: msg },
      { status: 500 }
    );
  }
}
