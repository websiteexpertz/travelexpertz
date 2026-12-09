import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/bookings
 * Retrieves paginated, filtered, and securely authorized bookings for the authenticated owner.
 */
export async function GET(request: NextRequest) {
  try {
    // 1. Authorize & reconcile owner identity
    const authResult = await verifyAndReconcileOwner(request);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const owner = authResult.owner;
    const db = await getDb();
    const bookingsCol = db.collection("bookings");
    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");

    // 2. Discover all properties belonging to this owner
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((id) => String(id));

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

    // Build unique property lookup and list for filters
    const propertyIdSet = new Set<string>();
    const propertyList: Array<{ _id: string; name: string; type: string }> = [];

    const addProperty = (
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

    ownerProps.forEach((p) => addProperty(p, "property"));
    ownedHotels.forEach((p) => addProperty(p, "hotel"));
    ownedHomestays.forEach((p) => addProperty(p, "homestay"));

    const propertyObjectIds = Array.from(propertyIdSet)
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const propertyIdStrings = Array.from(propertyIdSet);

    // 3. Build Owner Base Authorization Criteria
    const ownerAuthCriteria: Array<Record<string, unknown>> = [
      { ownerId: { $in: canonicalOwnerIds } },
      { ownerId: { $in: canonicalOwnerIdStrings } },
    ];

    if (propertyObjectIds.length > 0) {
      ownerAuthCriteria.push({ hotelId: { $in: propertyObjectIds } });
      ownerAuthCriteria.push({ homestayId: { $in: propertyObjectIds } });
      ownerAuthCriteria.push({ hotelId: { $in: propertyIdStrings } });
      ownerAuthCriteria.push({ homestayId: { $in: propertyIdStrings } });
    }

    const baseOwnerFilter: Record<string, unknown> = { $or: ownerAuthCriteria };

    // 4. Parse query parameters
    const { searchParams } = new URL(request.url);
    const search = (searchParams.get("search") || "").trim();
    const propertyId = (searchParams.get("propertyId") || "all").trim();
    const bookingStatus = (searchParams.get("bookingStatus") || "all").trim();
    const paymentStatus = (searchParams.get("paymentStatus") || "all").trim();
    const stayStatus = (searchParams.get("stayStatus") || "all").trim();
    const checkInFrom = searchParams.get("checkInFrom");
    const checkInTo = searchParams.get("checkInTo");
    const checkOutFrom = searchParams.get("checkOutFrom");
    const checkOutTo = searchParams.get("checkOutTo");
    const sort = (searchParams.get("sort") || "newest").trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "10", 10)));
    const skip = (page - 1) * limit;

    // 5. Construct Filter Query
    const queryConditions: Array<Record<string, unknown>> = [baseOwnerFilter];

    if (propertyId && propertyId !== "all") {
      const propFilter = ObjectId.isValid(propertyId)
        ? {
            $or: [
              { hotelId: new ObjectId(propertyId) },
              { homestayId: new ObjectId(propertyId) },
              { hotelId: propertyId },
              { homestayId: propertyId },
            ],
          }
        : {
            $or: [{ hotelId: propertyId }, { homestayId: propertyId }],
          };
      queryConditions.push(propFilter);
    }

    if (search) {
      const searchRegex = new RegExp(search, "i");
      queryConditions.push({
        $or: [
          { bookingReference: searchRegex },
          { guestName: searchRegex },
          { guestPhone: searchRegex },
          { guestEmail: searchRegex },
        ],
      });
    }

    if (bookingStatus && bookingStatus !== "all") {
      queryConditions.push({ bookingStatus: bookingStatus.toLowerCase() });
    }

    if (paymentStatus && paymentStatus !== "all") {
      const ps = paymentStatus.toLowerCase();
      if (ps === "paid" || ps === "completed") {
        queryConditions.push({
          paymentStatus: { $in: ["paid", "completed"] },
        });
      } else if (ps === "partially_paid") {
        queryConditions.push({
          $or: [
            { paymentStatus: "partially_paid" },
            {
              paymentOption: "commission",
              paymentStatus: { $in: ["paid", "completed"] },
              balanceDueAtHotel: { $gt: 0 },
            },
          ],
        });
      } else if (ps === "pending") {
        queryConditions.push({ paymentStatus: "pending" });
      } else if (ps === "failed") {
        queryConditions.push({ paymentStatus: "failed" });
      } else if (ps === "refunded") {
        queryConditions.push({
          $or: [
            { paymentStatus: "refunded" },
            { refundStatus: { $in: ["full", "partial"] } },
          ],
        });
      } else if (ps === "unpaid") {
        queryConditions.push({
          paymentStatus: { $in: ["unpaid", null, ""] },
        });
      }
    }

    if (stayStatus && stayStatus !== "all") {
      queryConditions.push({ stayStatus: stayStatus.toUpperCase() });
    }

    if (checkInFrom || checkInTo) {
      const checkInCondition: Record<string, Date> = {};
      if (checkInFrom) checkInCondition.$gte = new Date(checkInFrom);
      if (checkInTo) checkInCondition.$lte = new Date(checkInTo);
      queryConditions.push({ checkin: checkInCondition });
    }

    if (checkOutFrom || checkOutTo) {
      const checkOutCondition: Record<string, Date> = {};
      if (checkOutFrom) checkOutCondition.$gte = new Date(checkOutFrom);
      if (checkOutTo) checkOutCondition.$lte = new Date(checkOutTo);
      queryConditions.push({ checkout: checkOutCondition });
    }

    const finalQuery = queryConditions.length > 1 ? { $and: queryConditions } : queryConditions[0];

    // 6. Build Sorting
    let sortStage: Record<string, 1 | -1> = { createdAt: -1 };
    switch (sort) {
      case "oldest":
        sortStage = { createdAt: 1 };
        break;
      case "checkin_asc":
        sortStage = { checkin: 1 };
        break;
      case "checkout_asc":
        sortStage = { checkout: 1 };
        break;
      case "amount_desc":
        sortStage = { totalPrice: -1 };
        break;
      case "amount_asc":
        sortStage = { totalPrice: 1 };
        break;
      default:
        sortStage = { createdAt: -1 };
        break;
    }

    // 7. Calculate Summary Counts across ALL owner bookings
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    const [
      totalBookings,
      confirmedBookings,
      upcomingCheckIns,
      checkedInGuests,
      completedStays,
      cancelledBookings,
      matchingFilteredCount,
      rawBookings,
    ] = await Promise.all([
      bookingsCol.countDocuments(baseOwnerFilter),
      bookingsCol.countDocuments({ ...baseOwnerFilter, bookingStatus: "confirmed" }),
      bookingsCol.countDocuments({
        ...baseOwnerFilter,
        checkin: { $gte: startOfToday },
        stayStatus: { $nin: ["CHECKED_IN", "CHECKED_OUT"] },
        bookingStatus: { $ne: "cancelled" },
      }),
      bookingsCol.countDocuments({ ...baseOwnerFilter, stayStatus: "CHECKED_IN" }),
      bookingsCol.countDocuments({
        ...baseOwnerFilter,
        $or: [{ stayStatus: "CHECKED_OUT" }, { bookingStatus: "completed" }],
      }),
      bookingsCol.countDocuments({ ...baseOwnerFilter, bookingStatus: "cancelled" }),
      bookingsCol.countDocuments(finalQuery),
      bookingsCol
        .find(finalQuery)
        .sort(sortStage)
        .skip(skip)
        .limit(limit)
        .toArray(),
    ]);

    // 8. Enrich bookings with property and financial data
    const enrichedBookings = await Promise.all(
      rawBookings.map(async (booking: Record<string, unknown>) => {
        let propertyName = "Property";
        let propertyType = "Unknown";
        let roomName = String(booking.roomType || "Standard Room");
        let propertyCity = "";
        let propertyImage = "";

        const propId = booking.hotelId || booking.homestayId;
        if (propId) {
          const propIdStr = String(propId);
          const matchedProp = propertyList.find((p) => p._id === propIdStr);
          if (matchedProp) {
            propertyName = matchedProp.name;
            propertyType = matchedProp.type;
          } else {
            // Fallback query across collections
            try {
              const objId = ObjectId.isValid(propId as string | ObjectId)
                ? new ObjectId(propId as string | ObjectId)
                : null;
              if (objId) {
                const doc =
                  (await hotelsCol.findOne({ _id: objId }, { projection: { name: 1, city: 1, image: 1, rooms: 1 } })) ||
                  (await homestaysCol.findOne({ _id: objId }, { projection: { name: 1, city: 1, image: 1, rooms: 1 } })) ||
                  (await ownerPropertiesCol.findOne({ _id: objId }, { projection: { name: 1, city: 1, image: 1, rooms: 1 } }));

                if (doc) {
                  propertyName = doc.name || propertyName;
                  propertyCity = doc.city || "";
                  propertyImage = doc.image || "";

                  if (booking.roomId && Array.isArray(doc.rooms)) {
                    const r = doc.rooms.find((rm: { id?: string; type?: string }) => String(rm.id) === String(booking.roomId));
                    if (r && r.type) roomName = r.type;
                  }
                }
              }
            } catch {}
          }
        }

        // Financial calculations
        const totalPrice = Number(booking.totalPrice ?? booking.totalAmount ?? 0);
        const onlinePaid = Number(
          booking.amountPaid ?? booking.paidAmount ?? (booking.paymentStatus === "paid" ? totalPrice : 0)
        );
        const propertyPaid = Number(booking.paidAtPropertyAmount ?? 0);
        const totalPaid = onlinePaid + propertyPaid;
        const refundedAmount = Number(booking.refundAmount ?? 0);
        const outstandingAmount = Number(
          booking.balanceDueAtHotel ??
            booking.outstandingAmount ??
            Math.max(0, totalPrice - totalPaid)
        );

        // Derive UI payment status
        let derivedPaymentStatus = "unpaid";
        if (booking.refundStatus === "full" || booking.paymentStatus === "refunded") {
          derivedPaymentStatus = "refunded";
        } else if (booking.refundStatus === "partial") {
          derivedPaymentStatus = "partially_refunded";
        } else if (booking.paymentStatus === "paid" || booking.paymentStatus === "completed") {
          derivedPaymentStatus = outstandingAmount > 0 ? "partially_paid" : "paid";
        } else if (booking.paymentStatus === "partially_paid") {
          derivedPaymentStatus = "partially_paid";
        } else if (booking.paymentStatus === "failed") {
          derivedPaymentStatus = "failed";
        } else if (booking.paymentStatus === "pending") {
          derivedPaymentStatus = "pending";
        }

        const paymentOption =
          booking.paymentOption === "commission" ? "commission" : "full";

        return {
          _id: String(booking._id),
          bookingReference:
            booking.bookingReference || `YE-${String(booking._id).slice(-6).toUpperCase()}`,
          propertyName,
          propertyType,
          propertyCity,
          propertyImage,
          roomName,
          guestName: booking.guestName || "Guest",
          guestEmail: booking.guestEmail || "",
          guestPhone: booking.guestPhone || "",
          specialRequests: booking.specialRequests || "",
          checkin: booking.checkin,
          checkout: booking.checkout,
          guests: Number(booking.guests || 1),
          adults: Number(booking.adults || booking.guests || 1),
          children: Number(booking.children || 0),
          nights: Number(booking.nights || 1),

          // Financial snapshot
          basePrice: Number(booking.basePrice || 0),
          taxes: Number(booking.taxes || 0),
          taxBreakdown:
            ((booking.pricing as Record<string, unknown> | undefined)?.taxBreakdown as
              | Record<string, unknown>
              | null
              | undefined) || booking.taxBreakdown || null,
          discountAmount: Number(
            booking.discountAmount ??
              (booking.pricing as Record<string, unknown> | undefined)?.discountAmount ??
              0,
          ),
          platformFee: Number(booking.platformFee || 0),
          totalPrice,
          onlinePaid,
          propertyPaid,
          totalPaid,
          outstandingAmount,
          refundedAmount,
          paymentOption,
          paymentStatus: derivedPaymentStatus,
          rawPaymentStatus: booking.paymentStatus || "pending",
          bookingStatus: booking.bookingStatus || "pending",

          // Stay lifecycle
          stayStatus: booking.stayStatus || "NOT_CHECKED_IN",
          billingStatus: booking.billingStatus || "OPEN",
          actualCheckInAt: booking.actualCheckInAt,
          actualCheckOutAt: booking.actualCheckOutAt,
          billingFinalizedAt: booking.billingFinalizedAt,
          finalInvoiceNumber: booking.finalInvoiceNumber,
          finalInvoiceDocumentId: booking.finalInvoiceDocumentId,
          voucherDocumentId: booking.voucherDocumentId,

          createdAt: booking.createdAt,
        };
      })
    );

    return NextResponse.json({
      success: true,
      bookings: enrichedBookings,
      properties: propertyList,
      counts: {
        total: totalBookings,
        confirmed: confirmedBookings,
        upcomingCheckIns,
        checkedIn: checkedInGuests,
        completed: completedStays,
        cancelled: cancelledBookings,
      },
      pagination: {
        page,
        limit,
        total: matchingFilteredCount,
        totalPages: Math.ceil(matchingFilteredCount / limit) || 1,
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Bookings API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to fetch bookings";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
