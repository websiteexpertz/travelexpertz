import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

const REFUND_IN_PROGRESS = new Set(["pending", "initiated", "processing"]);
const REFUND_SUCCESS = new Set(["success", "completed", "refunded", "processed"]);

function toNumber(value: any): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function normalizePaymentStatus(raw: string | undefined | null): string {
  const s = (raw || "").toLowerCase().replace(/[_\s-]+/g, "");
  if (!s) return "pending";
  if (s.includes("success") || s === "paid" || s === "captured" || s === "authorized") return "success";
  if (s.includes("fail")) return "failed";
  if (s.includes("refund")) return "refunded";
  if (s.includes("cancel")) return "cancelled";
  if (s.includes("pending") || s.includes("initiated") || s.includes("created")) return "pending";
  return "pending";
}

/**
 * GET /api/traveller/payments
 * Payment history derived from real payment records: cashfree_payments
 * (linked via booking_payment_links.orderId) and the payment fields on the
 * bookings collection itself. Optionally ?status=success|pending|failed|refunded&search=&page=
 */
export async function GET(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const db = await getDb();
    const { searchParams } = new URL(request.url);
    const statusFilter = (searchParams.get("status") || "").toLowerCase();
    const search = (searchParams.get("search") || "").trim().toLowerCase();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10) || 1);
    const limit = Math.min(50, Math.max(5, parseInt(searchParams.get("limit") || "12", 10) || 12));

    const bookings = await db
      .collection("bookings")
      .find({ userId: new ObjectId(user.userId) })
      .sort({ createdAt: -1 })
      .limit(500)
      .toArray();

    // Map orderId -> cashfree payment row for enriched status/reference.
    const orderIds = bookings.map((b: any) => b.orderId).filter(Boolean);
    const cashfreePayments = orderIds.length
      ? await db
          .collection("cashfree_payments")
          .find({ order_id: { $in: orderIds } })
          .toArray()
      : [];
    const cfByOrder = new Map<string, any>();
    for (const p of cashfreePayments) {
      if (p.order_id) cfByOrder.set(String(p.order_id), p);
    }

    const rows: any[] = [];
    const seenKeys = new Set<string>();

    for (const booking of bookings) {
      const cf = booking.orderId ? cfByOrder.get(String(booking.orderId)) : null;
      const total = toNumber(booking.totalAmount ?? booking.total_amount);
      const paid = toNumber(booking.paidAmount ?? booking.amount_paid ?? booking.amountPaid);
      const currency = booking.currency || cf?.order_currency || "INR";
      const method = cf?.payment_method || cf?.payment_group || booking.paymentMethod || null;

      // Primary payment record (latest attempt wins for status display).
      const paymentStatusRaw = cf?.payment_status || cf?.paymentStatus || booking.paymentStatus;
      const paymentStatus = normalizePaymentStatus(paymentStatusRaw);
      const refundStatusRaw = (cf?.refund_status || booking.refundStatus || "").toLowerCase();
      const hasActiveRefund = REFUND_IN_PROGRESS.has(refundStatusRaw);
      const hasSuccessRefund = REFUND_SUCCESS.has(refundStatusRaw);

      const bookingRef = booking.bookingReference || booking._id?.toString();
      const propertyName =
        booking.propertyName || booking.hotelName || booking.homestayName || "Booking";
      const txnId =
        cf?.cf_payment_id ||
        cf?.payment_id ||
        booking.paymentId ||
        booking.gatewayPaymentId ||
        null;
      const txnDate = cf?.payment_time || cf?.paymentTime || booking.paymentDate || booking.updatedAt || booking.createdAt;

      const key = `${booking.orderId || booking._id}`;
      seenKeys.add(key);
      rows.push({
        key,
        bookingId: booking._id?.toString(),
        orderId: booking.orderId || null,
        transactionId: txnId ? String(txnId) : bookingRef,
        bookingReference: bookingRef,
        propertyName,
        type: booking.bookingType || booking.propertyType || "hotel",
        amount: total,
        paidAmount: paid || (paymentStatus === "success" ? total : 0),
        currency,
        paymentMethod: method ? String(method).toUpperCase() : "ONLINE",
        status: hasActiveRefund ? "refund_initiated" : hasSuccessRefund ? "refunded" : paymentStatus,
        paymentStatus,
        refundStatus: refundStatusRaw || null,
        gateway: cf ? "Cashfree" : "Platform",
        date: txnDate,
        createdAt: booking.createdAt,
        checkIn: booking.checkin || booking.checkIn,
        checkOut: booking.checkout || booking.checkOut,
      });
    }

    // Include orphan cashfree payment rows that could not be linked to a booking.
    const linkedOrderIds = new Set(orderIds.map(String));
    const orphanCf = cashfreePayments.filter(
      (p: any) => p.order_id && !linkedOrderIds.has(String(p.order_id))
    );
    for (const p of orphanCf) {
      const key = `cf-${p._id}`;
      if (seenKeys.has(key)) continue;
      const status = REFUND_SUCCESS.has(String(p.refund_status || "").toLowerCase()) ? "refunded" : normalizePaymentStatus(p.payment_status || p.paymentStatus);
      rows.push({
        key,
        bookingId: null,
        orderId: p.order_id,
        transactionId: p.cf_payment_id || p.payment_id || p.order_id,
        bookingReference: null,
        propertyName: "Online payment",
        type: "other",
        amount: toNumber(p.order_amount ?? p.orderAmount),
        paidAmount: status === "success" ? toNumber(p.order_amount ?? p.orderAmount) : 0,
        currency: p.order_currency || "INR",
        paymentMethod: (p.payment_method || p.payment_group || "ONLINE").toUpperCase(),
        status,
        paymentStatus: status,
        refundStatus: p.refund_status || null,
        gateway: "Cashfree",
        date: p.payment_time || p.paymentTime || p.updatedAt || p.createdAt,
        createdAt: p.createdAt,
        checkIn: null,
        checkOut: null,
      });
    }

    rows.sort((a, b) => new Date(b.date || b.createdAt || 0).getTime() - new Date(a.date || a.createdAt || 0).getTime());

    // Filters
    let filtered = rows;
    if (statusFilter === "success" || statusFilter === "completed") {
      filtered = filtered.filter((r) => r.status === "success" || r.status === "refunded");
    } else if (["pending", "failed", "cancelled", "refunded"].includes(statusFilter)) {
      filtered = filtered.filter((r) => r.status === statusFilter || (statusFilter === "refunded" && r.status === "refund_initiated"));
    }
    if (search) {
      filtered = filtered.filter((r) =>
        [r.transactionId, r.bookingReference, r.propertyName, r.orderId]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(search))
      );
    }

    const total = filtered.length;
    const paged = filtered.slice((page - 1) * limit, page * limit);

    return NextResponse.json({
      payments: paged,
      pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
    });
  } catch (error) {
    console.error("Traveller payments list error:", error);
    return NextResponse.json({ error: "Failed to load payment history" }, { status: 500 });
  }
}
