import { ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

const cashfreeBaseUrl = process.env.CASHFREE_ENV === "production"
  ? "https://api.cashfree.com/pg"
  : "https://sandbox.cashfree.com/pg";

export async function POST(request: Request) {
  try {
    const { bookingId, orderId } = await request.json();
    if (!bookingId || !ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Valid cab booking ID is required" }, { status: 400 });
    }

    const db = await getDb();
    const bookings = db.collection("cabBookings");
    const booking = await bookings.findOne({ _id: new ObjectId(bookingId) });
    if (!booking?.cashfreeOrderId) {
      return NextResponse.json({ error: "Cab payment order not found" }, { status: 404 });
    }

    // The order_id returned by Cashfree must match the order stored on this
    // booking — never trust client-supplied identifiers alone.
    if (typeof orderId === "string" && orderId && orderId !== booking.cashfreeOrderId) {
      return NextResponse.json({ error: "Payment order does not match this booking." }, { status: 409 });
    }

    const appId = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;
    if (booking.cashfreeOrderId.startsWith("DEV_CAB_") || !appId || !secretKey) {
      if (process.env.NODE_ENV !== "production") {
        await bookings.updateOne(
          { _id: new ObjectId(bookingId) },
          {
            $set: {
              paymentStatus: "paid",
              status: "confirmed",
              paymentGateway: "cashfree_simulated",
              paymentId: booking.cashfreeOrderId,
              paymentMethod: "simulated",
              paidAt: new Date(),
              updatedAt: new Date(),
            },
          },
        );
        return NextResponse.json({
          status: "PAID",
          bookingReference: booking.bookingReference,
          estimatedFare: Number(booking.estimatedFare),
        });
      }
      return NextResponse.json({ error: "Cashfree credentials are not configured" }, { status: 500 });
    }

    const response = await fetch(`${cashfreeBaseUrl}/orders/${encodeURIComponent(booking.cashfreeOrderId)}`, {
      headers: {
        "x-client-id": appId,
        "x-client-secret": secretKey,
        "x-api-version": "2023-08-01",
      },
    });
    const order = await response.json();
    if (!response.ok) {
      console.error("Cashfree cab payment verification failed", order);
      return NextResponse.json({ error: "Could not verify cab payment" }, { status: 502 });
    }

    if (order.order_status !== "PAID") {
      return NextResponse.json({ status: order.order_status || "PENDING" });
    }

    // Validate amount and currency against the authoritative booking record.
    const expectedAmount = Number(booking.estimatedFare);
    const orderAmount = Number(order.order_amount);
    const amountMatches =
      Number.isFinite(orderAmount) &&
      Number.isFinite(expectedAmount) &&
      Math.abs(orderAmount - expectedAmount) < 0.01;
    if (order.order_currency !== "INR" || !amountMatches) {
      console.error("Cab payment verification mismatch", {
        bookingId,
        orderId: booking.cashfreeOrderId,
        orderAmount: order.order_amount,
        orderCurrency: order.order_currency,
        expectedAmount,
      });
      return NextResponse.json(
        { error: "Payment amount or currency does not match this booking." },
        { status: 409 },
      );
    }

    let paymentId = booking.cashfreeOrderId;
    let paymentMethod = "cashfree";
    const paymentsResponse = await fetch(`${cashfreeBaseUrl}/orders/${encodeURIComponent(booking.cashfreeOrderId)}/payments`, {
      headers: {
        "x-client-id": appId,
        "x-client-secret": secretKey,
        "x-api-version": "2023-08-01",
      },
    });
    if (paymentsResponse.ok) {
      const payments = await paymentsResponse.json();
      const successfulPayment = Array.isArray(payments)
        ? payments.find((payment: { payment_status?: string; payment_amount?: number }) => {
            if (payment.payment_status !== "SUCCESS") return false;
            const paidAmount = Number(payment.payment_amount);
            return !Number.isFinite(paidAmount) || Math.abs(paidAmount - expectedAmount) < 0.01;
          })
        : undefined;
      if (successfulPayment) {
        paymentId = successfulPayment.cf_payment_id?.toString() || paymentId;
        paymentMethod = successfulPayment.payment_group || paymentMethod;
      }
    }

    await bookings.updateOne(
      { _id: new ObjectId(bookingId), paymentStatus: { $ne: "paid" } },
      {
        $set: {
          paymentStatus: "paid",
          status: "confirmed",
          paymentGateway: "cashfree",
          paymentId,
          paymentMethod,
          paidAt: new Date(),
          updatedAt: new Date(),
        },
      },
    );

    return NextResponse.json({
      status: "PAID",
      bookingReference: booking.bookingReference,
      estimatedFare: Number(booking.estimatedFare),
    });
  } catch (error) {
    console.error("Cashfree cab payment verification failed", error);
    return NextResponse.json({ error: "Cab payment verification failed" }, { status: 500 });
  }
}
