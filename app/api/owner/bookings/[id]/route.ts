import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/bookings/[id]
 * Retrieves authorized detailed booking information structured into 4 sections:
 * 1. Booking Overview
 * 2. Payment Details (Financial Breakdown, Gateway Transactions, Refund, Settlement Notice)
 * 3. Stay Details (Stay Status, Timestamps, Billing Status, Actions)
 * 4. Documents (Voucher, Final Invoice)
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
    }

    // 1. Authorize owner identity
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
    const documentsCol = db.collection("booking_documents");

    // 2. Fetch target booking
    const bookingQuery = ObjectId.isValid(id)
      ? { $or: [{ _id: new ObjectId(id) }, { bookingReference: id }] }
      : { bookingReference: id };

    const booking = await bookingsCol.findOne(bookingQuery);
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // 3. Verify Ownership Authorization
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    let isAuthorized = false;

    // Check direct ownerId on booking
    if (booking.ownerId) {
      const bOwnerStr = String(booking.ownerId);
      if (canonicalOwnerIdStrings.includes(bOwnerStr)) {
        isAuthorized = true;
      }
    }

    // Check via property ownership if not verified yet
    if (!isAuthorized) {
      const propId = booking.hotelId || booking.homestayId;
      if (propId) {
        const propObjId = ObjectId.isValid(propId) ? new ObjectId(propId) : null;
        if (propObjId) {
          const ownerMatchQuery = {
            _id: propObjId,
            $or: [
              { ownerId: { $in: canonicalOwnerIds } },
              { ownerId: { $in: canonicalOwnerIdStrings } },
            ],
          };

          const [inOwnerProps, inHotels, inHomestays] = await Promise.all([
            ownerPropertiesCol.findOne(ownerMatchQuery),
            hotelsCol.findOne(ownerMatchQuery),
            homestaysCol.findOne(ownerMatchQuery),
          ]);

          if (inOwnerProps || inHotels || inHomestays) {
            isAuthorized = true;
          }
        }
      }
    }

    if (!isAuthorized) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to view this booking." },
        { status: 403 }
      );
    }

    // 4. Fetch associated property details
    const propId = booking.hotelId || booking.homestayId;
    let propertyDetails = {
      name: "Property",
      type: booking.hotelId ? "Hotel" : "Homestay",
      address: "",
      city: "",
      state: "",
      location: "",
      landmark: "",
      contactPhone: "",
      contactEmail: "",
      image: "",
    };
    let roomDetails = {
      name: booking.roomType || "Standard Room",
      type: booking.roomType || "Standard",
      bedType: "Standard Bed",
      maxGuests: booking.guests || 2,
      price: booking.basePrice || 0,
    };

    if (propId) {
      const propObjId = ObjectId.isValid(propId) ? new ObjectId(propId) : null;
      if (propObjId) {
        const propDoc =
          (await hotelsCol.findOne({ _id: propObjId })) ||
          (await homestaysCol.findOne({ _id: propObjId })) ||
          (await ownerPropertiesCol.findOne({ _id: propObjId }));

        if (propDoc) {
          propertyDetails = {
            name: propDoc.name || propDoc.propertyName || propDoc.hotelName || "Property",
            type: propDoc.type || (booking.hotelId ? "Hotel" : "Homestay"),
            address: propDoc.address || propDoc.location || "",
            city: propDoc.city || "",
            state: propDoc.state || "",
            location: propDoc.location || "",
            landmark: propDoc.landmark || "",
            contactPhone: propDoc.hostPhone || propDoc.contactPerson?.phone || "",
            contactEmail: propDoc.hostEmail || propDoc.contactPerson?.email || "",
            image: propDoc.image || propDoc.images?.[0] || "",
          };

          if (booking.roomId && Array.isArray(propDoc.rooms)) {
            const foundRoom = propDoc.rooms.find(
              (r: { id?: string }) => String(r.id) === String(booking.roomId)
            );
            if (foundRoom) {
              roomDetails = {
                name: foundRoom.type || foundRoom.name || roomDetails.name,
                type: foundRoom.type || roomDetails.type,
                bedType: foundRoom.bedType || roomDetails.bedType,
                maxGuests: foundRoom.maxGuests || roomDetails.maxGuests,
                price: foundRoom.price || roomDetails.price,
              };
            }
          }
        }
      }
    }

    // 5. Compute Financial Breakdown & Status
    const totalPrice = Number(booking.totalPrice ?? booking.totalAmount ?? 0);
    const basePrice = Number(booking.basePrice ?? 0);
    const taxes = Number(booking.taxes ?? 0);
    const platformFee = Number(booking.platformFee ?? 0);
    const onlineReceived = Number(
      booking.amountPaid ?? booking.paidAmount ?? (booking.paymentStatus === "paid" ? totalPrice : 0)
    );
    const propertyReceived = Number(booking.paidAtPropertyAmount ?? 0);
    const totalReceived = onlineReceived + propertyReceived;
    const refundedAmount = Number(booking.refundAmount ?? 0);
    const outstandingAmount = Number(
      booking.balanceDueAtHotel ??
        booking.outstandingAmount ??
        Math.max(0, totalPrice - totalReceived)
    );

    const paymentOption =
      booking.paymentOption === "commission" ? "commission" : "full";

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

    // Sanitize transactions
    const transactions = [];
    if (booking.cashfreeOrderId || booking.paymentId || booking.paidAt) {
      transactions.push({
        gateway: booking.paymentGateway || "Cashfree",
        method: booking.paymentMethod || "Online Transfer",
        orderId: booking.cashfreeOrderId || "N/A",
        transactionId: booking.paymentId || booking.cashfreeOrderId || "N/A",
        amount: onlineReceived || totalPrice,
        status: booking.paymentStatus === "paid" || booking.paymentStatus === "completed" ? "SUCCESS" : (booking.paymentStatus || "PENDING").toUpperCase(),
        timestamp: booking.paidAt || booking.createdAt,
      });
    }

    // Front-desk payment records if any
    const propertyPayments = Array.isArray(booking.paymentsRecordedAtProperty)
      ? booking.paymentsRecordedAtProperty.map((p: { amount?: number; method?: string; date?: string; recordedAt?: string; reference?: string; recordedBy?: string }) => ({
          amount: Number(p.amount || 0),
          method: p.method || "Cash",
          date: p.date || p.recordedAt || booking.createdAt,
          reference: p.reference || "Front Desk",
          recordedBy: p.recordedBy || "Host",
        }))
      : [];

    // 6. Fetch Associated Documents (Voucher, Invoice)
    const bookingDocQuery = ObjectId.isValid(booking._id)
      ? {
          $or: [
            { bookingId: String(booking._id) },
            { bookingId: new ObjectId(booking._id) },
            { bookingReference: booking.bookingReference },
          ],
        }
      : { bookingReference: booking.bookingReference };

    const attachedDocs = await documentsCol.find(bookingDocQuery).toArray();

    interface AttachedDocView {
      documentId: string;
      documentNumber: string;
      status: string;
      generatedAt: string | Date;
      downloadUrl: string | null;
    }

    let voucherDoc: AttachedDocView | null = null;
    let invoiceDoc: AttachedDocView | null = null;

    attachedDocs.forEach((d) => {
      const docType = (d.documentType || d.type || "").toLowerCase();
      if (docType.includes("voucher")) {
        voucherDoc = {
          documentId: String(d.documentId || d._id),
          documentNumber: String(d.documentNumber || d.voucherNumber || "VOUCHER"),
          status: String(d.status || "VALID"),
          generatedAt: d.generatedAt || d.createdAt,
          downloadUrl: `/api/bookings/${booking._id}/documents/${d.documentId || d.documentNumber || d._id}`,
        };
      } else if (docType.includes("invoice")) {
        invoiceDoc = {
          documentId: String(d.documentId || d._id),
          documentNumber: String(d.documentNumber || d.invoiceNumber || booking.finalInvoiceNumber || "INVOICE"),
          status: String(d.status || "VALID"),
          generatedAt: d.generatedAt || d.createdAt,
          downloadUrl: `/api/bookings/${booking._id}/documents/${d.documentId || d.documentNumber || d._id}`,
        };
      }
    });

    // Fallback if finalInvoiceNumber exists on booking directly
    if (!invoiceDoc && booking.finalInvoiceNumber) {
      invoiceDoc = {
        documentId: booking.finalInvoiceDocumentId || "final-invoice",
        documentNumber: booking.finalInvoiceNumber,
        status: "FINALIZED",
        generatedAt: booking.billingFinalizedAt,
        downloadUrl: booking.finalInvoiceDocumentId
          ? `/api/bookings/${booking._id}/documents/${booking.finalInvoiceDocumentId}`
          : null,
      };
    }

    return NextResponse.json({
      success: true,
      data: {
        _id: String(booking._id),
        bookingReference:
          booking.bookingReference || `YE-${String(booking._id).slice(-6).toUpperCase()}`,
        bookingStatus: booking.bookingStatus || "pending",
        createdAt: booking.createdAt,

        // 1. Overview Tab Data
        overview: {
          property: propertyDetails,
          room: roomDetails,
          guest: {
            name: booking.guestName || "Guest",
            email: booking.guestEmail || "",
            phone: booking.guestPhone || "",
            specialRequests: booking.specialRequests || "",
          },
          schedule: {
            checkinDate: booking.checkin,
            checkoutDate: booking.checkout,
            checkInTime: booking.checkInTime || "2:00 PM",
            checkOutTime: booking.checkOutTime || "11:00 AM",
            nights: Number(booking.nights || 1),
            guests: Number(booking.guests || 1),
            adults: Number(booking.adults || booking.guests || 1),
            children: Number(booking.children || 0),
          },
        },

        // 2. Payment Tab Data
        payment: {
          summary: {
            totalAmount: totalPrice,
            amountReceived: totalReceived,
            onlineReceived,
            propertyReceived,
            outstandingAmount,
            refundedAmount,
          },
          breakdown: {
            basePrice,
            taxes,
            taxBreakdown:
              booking.pricing?.taxBreakdown || booking.taxBreakdown || null,
            roomItems: Array.isArray(booking.roomItems) ? booking.roomItems : [],
            discountAmount: Number(
              booking.discountAmount ?? booking.pricing?.discountAmount ?? 0,
            ),
            platformFee,
            totalPrice,
            onlineReceived,
            propertyReceived,
            outstandingAmount,
          },
          arrangement: {
            option: paymentOption,
            label:
              paymentOption === "commission"
                ? "Advance Payment (Pay Balance at Property)"
                : "Full Online Payment",
            balanceDueAtHotel: outstandingAmount,
          },
          status: derivedPaymentStatus,
          rawStatus: booking.paymentStatus,
          transactions,
          propertyPayments,
          refund: {
            status: booking.refundStatus || "none",
            amount: refundedAmount,
            reference: booking.refundReference || null,
            date: booking.refundedAt || null,
          },
          settlement: {
            available: false,
            message: "Settlement information is not yet available.",
            notice:
              "Owner settlement calculations and payout histories will be managed in Step 5 (Revenue & Settlements).",
          },
        },

        // 3. Stay Tab Data
        stay: {
          stayStatus: booking.stayStatus || "NOT_CHECKED_IN",
          billingStatus: booking.billingStatus || "OPEN",
          actualCheckInAt: booking.actualCheckInAt || null,
          actualCheckOutAt: booking.actualCheckOutAt || null,
          billingFinalizedAt: booking.billingFinalizedAt || null,
          canCheckIn:
            booking.stayStatus !== "CHECKED_IN" &&
            booking.stayStatus !== "CHECKED_OUT" &&
            booking.bookingStatus !== "cancelled",
          canCheckOut:
            booking.stayStatus === "CHECKED_IN" &&
            booking.bookingStatus !== "cancelled",
          canFinalizeBilling:
            booking.stayStatus === "CHECKED_OUT" &&
            booking.billingStatus !== "FINALIZED",
          outstandingBalance: outstandingAmount,
        },

        // 4. Documents Tab Data
        documents: {
          voucher: voucherDoc,
          invoice: invoiceDoc,
          isInvoiceAvailable: !!invoiceDoc,
          invoiceNotice:
            !invoiceDoc && booking.billingStatus !== "FINALIZED"
              ? "Final invoice will be available after billing finalization."
              : null,
        },
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Booking Detail API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to fetch booking details";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
