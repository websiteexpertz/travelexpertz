import { createHash } from "crypto";
import { MongoClient, ObjectId } from "mongodb";
import { NextResponse } from "next/server";
import {
  findBookingReviewSession,
  getValidatedUserId,
} from "@/lib/services/booking-review";

const cashfreeBaseUrl =
  process.env.CASHFREE_ENV === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";

export async function POST(request: Request) {
  try {
    const { bookingId } = await request.json();
    if (!bookingId || !ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Valid booking ID is required" }, { status: 400 });
    }

    const client = new MongoClient(process.env.MONGODB_URI || "mongodb://localhost:27017");
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || "travelexpertz");
    const booking = await db.collection("bookings").findOne({ _id: new ObjectId(bookingId) });

    if (!booking) {
      await client.close();
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // Authoritative session validation: only the authenticated customer who
    // owns this booking may initialize payment. Never trust the client.
    const sessionUserId = await getValidatedUserId(request);
    if (!sessionUserId) {
      await client.close();
      return NextResponse.json(
        { error: "Please log in to continue with payment.", code: "AUTH_REQUIRED" },
        { status: 401 },
      );
    }
    if (booking.userId && String(booking.userId) !== sessionUserId.toHexString()) {
      await client.close();
      return NextResponse.json(
        { error: "This payment does not belong to your account.", code: "BOOKING_OWNERSHIP_MISMATCH" },
        { status: 403 },
      );
    }

    if (
      booking.bookingQuoteId &&
      (await findBookingReviewSession(request, db))?._id?.toString() !== booking.bookingQuoteId
    ) {
      await client.close();
      return NextResponse.json({ error: "This payment session is not available." }, { status: 403 });
    }
    if (
      booking.bookingQuoteId &&
      new Date(booking.paymentExpiresAt || 0).getTime() <= Date.now()
    ) {
      await client.close();
      return NextResponse.json(
        { error: "This payment attempt expired. Return to the property and start again." },
        { status: 410 },
      );
    }
    if (booking.paymentStatus !== "pending" || booking.bookingStatus !== "pending") {
      await client.close();
      return NextResponse.json({ error: "This booking is not awaiting payment." }, { status: 409 });
    }
    const totalPrice = Number(booking.amountToPay ?? booking.totalPrice);
    if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
      await client.close();
      return NextResponse.json({ error: "Invalid booking payment amount" }, { status: 400 });
    }
    if (
      booking.cashfreeOrderAmount !== undefined &&
      Number(booking.cashfreeOrderAmount) !== Number(totalPrice.toFixed(2))
    ) {
      await client.close();
      return NextResponse.json({ error: "The saved Cashfree order amount does not match this booking." }, { status: 409 });
    }
    if (booking.cashfreePaymentSessionId) {
      await client.close();
      return NextResponse.json({ paymentSessionId: booking.cashfreePaymentSessionId });
    }

    const appId = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;
    const getOrigin = () => {
      if (process.env.CASHFREE_ENV === "production") {
        if (process.env.NEXT_PUBLIC_APP_URL?.startsWith("https://")) {
          return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
        }
        const proto = request.headers.get("x-forwarded-proto");
        const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
        if (proto === "https" && host) {
          return `https://${host}`;
        }
        return "https://www.yatraexpertz.com";
      }
      return (process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin).replace(/\/$/, "");
    };

    const origin = getOrigin();

    if (!appId || !secretKey) {
      if (process.env.NODE_ENV !== "production") {
        const orderId = `DEV_${bookingId}`;
        await db.collection("bookings").updateOne(
          { _id: new ObjectId(bookingId), paymentStatus: "pending" },
          {
            $set: {
              cashfreeOrderId: orderId,
              cashfreeOrderAmount: Number(totalPrice.toFixed(2)),
              updatedAt: new Date(),
            },
          },
        );
        await client.close();
        return NextResponse.json({
          mock: true,
          bookingId,
          orderId,
          redirectUrl: `${origin}/booking/confirm?bookingId=${bookingId}&order_id=${orderId}`,
        });
      }
      await client.close();
      return NextResponse.json({ error: "Cashfree credentials are not configured" }, { status: 500 });
    }
    await client.close();

    if (process.env.CASHFREE_ENV === "production" && !/^https:\/\/[^/]+/.test(origin)) {
      return NextResponse.json({ error: "Cashfree production requires an HTTPS return URL" }, { status: 400 });
    }
    const orderId = `YE_${bookingId}`;
    const digest = createHash("sha256").update(`cashfree-booking-${bookingId}`).digest("hex");
    const idempotencyKey = `${digest.slice(0, 8)}-${digest.slice(8, 12)}-4${digest.slice(13, 16)}-a${digest.slice(17, 20)}-${digest.slice(20, 32)}`;

    const response = await fetch(`${cashfreeBaseUrl}/orders`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-client-id": appId,
        "x-client-secret": secretKey,
        "x-api-version": "2023-08-01",
        "x-idempotency-key": idempotencyKey,
      },
      body: JSON.stringify({
        order_id: orderId,
        order_amount: Number(totalPrice.toFixed(2)),
        order_currency: "INR",
        customer_details: {
          customer_id: String(booking.userId || bookingId).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 50),
          customer_name: booking.guestName,
          customer_email: booking.guestEmail,
          customer_phone: booking.guestPhone,
        },
        order_meta: {
          return_url: `${origin}/booking/confirm?bookingId=${bookingId}&order_id={order_id}`,
        },
      }),
    });

    const cashfreeOrder = await response.json();
    if (!response.ok) {
      console.error("Cashfree order creation failed", cashfreeOrder);
      return NextResponse.json({
        error: "Failed to create Cashfree order",
        details: cashfreeOrder.message || cashfreeOrder.error || cashfreeOrder,
      }, { status: 502 });
    }

    if (!cashfreeOrder.payment_session_id) {
      return NextResponse.json({ error: "Cashfree did not return a payment session." }, { status: 502 });
    }
    const mongoClient = new MongoClient(process.env.MONGODB_URI || "mongodb://localhost:27017");
    await mongoClient.connect();
    await mongoClient.db(process.env.MONGODB_DB || "travelexpertz").collection("bookings").updateOne(
      { _id: new ObjectId(bookingId), paymentStatus: "pending" },
      {
        $set: {
          cashfreeOrderId: orderId,
          cashfreePaymentSessionId: cashfreeOrder.payment_session_id,
          cashfreeOrderAmount: Number(totalPrice.toFixed(2)),
          updatedAt: new Date(),
        },
      }
    );
    await mongoClient.close();

    return NextResponse.json({ paymentSessionId: cashfreeOrder.payment_session_id });
  } catch (error) {
    console.error("Cashfree checkout initialization failed", error);
    return NextResponse.json({ error: "Failed to initialize checkout" }, { status: 500 });
  }
}
