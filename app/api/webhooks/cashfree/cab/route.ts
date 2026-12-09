import { createHmac, timingSafeEqual } from "crypto";
import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

const cashfreeBaseUrl =
  process.env.CASHFREE_ENV === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";

/**
 * Cashfree webhook endpoint for cab bookings.
 *
 * Configure in the Cashfree dashboard as the webhook URL for cab orders:
 *   https://<domain>/api/webhooks/cashfree/cab
 *
 * Security:
 *  - The x-webhook-signature header is verified as base64(HMAC-SHA256(
 *    timestamp + rawBody, CASHFREE_SECRET_KEY)).
 *  - The order status is never trusted from the payload alone; the order is
 *    re-fetched from the Cashfree API and amount/currency are validated
 *    against the MongoDB booking before marking it paid.
 *  - Updates are guarded by paymentStatus != "paid", so repeated webhook
 *    deliveries, retries and the return-page verify call cannot create
 *    duplicate state changes.
 */
export async function POST(request: NextRequest) {
  const secretKey = process.env.CASHFREE_SECRET_KEY;
  if (!secretKey) {
    return NextResponse.json({ error: "Webhook not configured" }, { status: 503 });
  }

  const rawBody = await request.text();
  const timestamp = request.headers.get("x-webhook-timestamp") || "";
  const signature = request.headers.get("x-webhook-signature") || "";

  const expected = createHmac("sha256", secretKey)
    .update(timestamp + rawBody)
    .digest("base64");

  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expected);
  const signatureValid =
    sigBuffer.length === expectedBuffer.length &&
    timingSafeEqual(sigBuffer, expectedBuffer);
  if (!signatureValid) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }

  let payload: {
    type?: string;
    data?: { order?: { order_id?: string } };
  };
  try {
    payload = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "Invalid payload" }, { status: 400 });
  }

  const eventType = String(payload?.type || "");
  const orderId = String(payload?.data?.order?.order_id || "");
  const match = orderId.match(/^CAB_([a-fA-F0-9]{24})_\d+$/);
  if (!match) {
    // Not a cab order — acknowledge and ignore.
    return NextResponse.json({ received: true, ignored: true });
  }
  const bookingId = match[1];

  try {
    const db = await getDb();
    const bookings = db.collection("cabBookings");
    const booking = await bookings.findOne({ _id: new ObjectId(bookingId) });
    if (!booking) {
      return NextResponse.json({ received: true, ignored: true });
    }

    if (eventType === "PAYMENT_SUCCESS_WEBHOOK") {
      const appId = process.env.CASHFREE_APP_ID;
      if (!appId) {
        return NextResponse.json({ error: "Cashfree credentials are not configured" }, { status: 500 });
      }

      const orderResponse = await fetch(`${cashfreeBaseUrl}/orders/${encodeURIComponent(orderId)}`, {
        headers: {
          "x-client-id": appId,
          "x-client-secret": secretKey,
          "x-api-version": "2023-08-01",
        },
      });
      const order = await orderResponse.json().catch(() => ({}));
      if (!orderResponse.ok) {
        console.error("Cashfree cab webhook order fetch failed", order);
        return NextResponse.json({ error: "Could not verify order" }, { status: 502 });
      }
      if (order.order_status !== "PAID") {
        return NextResponse.json({ received: true, status: order.order_status || "PENDING" });
      }

      const expectedAmount = Number(booking.estimatedFare);
      const orderAmount = Number(order.order_amount);
      const amountMatches =
        Number.isFinite(orderAmount) &&
        Number.isFinite(expectedAmount) &&
        Math.abs(orderAmount - expectedAmount) < 0.01;
      if (order.order_currency !== "INR" || !amountMatches || order.order_id !== booking.cashfreeOrderId) {
        console.error("Cab webhook order mismatch", {
          bookingId,
          orderId,
          storedOrderId: booking.cashfreeOrderId,
          orderAmount: order.order_amount,
          orderCurrency: order.order_currency,
          expectedAmount,
        });
        return NextResponse.json({ error: "Order does not match booking" }, { status: 409 });
      }

      let paymentId = orderId;
      let paymentMethod = "cashfree";
      const paymentsResponse = await fetch(`${cashfreeBaseUrl}/orders/${encodeURIComponent(orderId)}/payments`, {
        headers: {
          "x-client-id": appId,
          "x-client-secret": secretKey,
          "x-api-version": "2023-08-01",
        },
      });
      if (paymentsResponse.ok) {
        const payments = await paymentsResponse.json();
        const successfulPayment = Array.isArray(payments)
          ? payments.find(
              (payment: { payment_status?: string; payment_amount?: number }) =>
                payment.payment_status === "SUCCESS" &&
                (!Number.isFinite(Number(payment.payment_amount)) ||
                  Math.abs(Number(payment.payment_amount) - expectedAmount) < 0.01),
            )
          : undefined;
        if (successfulPayment) {
          paymentId = successfulPayment.cf_payment_id?.toString() || paymentId;
          paymentMethod = successfulPayment.payment_group || paymentMethod;
        }
      }

      const result = await bookings.updateOne(
        { _id: new ObjectId(bookingId), paymentStatus: { $ne: "paid" } },
        {
          $set: {
            paymentStatus: "paid",
            status: booking.status === "cancelled" ? "cancelled" : "confirmed",
            paymentGateway: "cashfree",
            paymentId,
            paymentMethod,
            paidAt: new Date(),
            updatedAt: new Date(),
          },
        },
      );

      return NextResponse.json({ received: true, updated: result.modifiedCount > 0 });
    }

    if (eventType === "PAYMENT_FAILED_WEBHOOK") {
      await bookings.updateOne(
        { _id: new ObjectId(bookingId), paymentStatus: { $in: ["unpaid", "pending"] } },
        { $set: { paymentStatus: "failed", updatedAt: new Date() } },
      );
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("Cashfree cab webhook processing failed", error);
    return NextResponse.json({ error: "Webhook processing failed" }, { status: 500 });
  }
}
