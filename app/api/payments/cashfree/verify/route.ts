import { ObjectId, type Document } from "mongodb";
import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { enqueueBookingConfirmedNotifications } from "@/lib/services/notifications/queue";
import { NotificationProcessor } from "@/lib/services/notifications/processor";
import { emitBookingConfirmedFromDoc } from "@/lib/owner-notifications/integrations";
import {
  emitTravellerPaymentReceivedFromDoc,
  emitTravellerPaymentFailedFromDoc,
} from "@/lib/traveller-notifications/integrations";

const cashfreeBaseUrl =
  process.env.CASHFREE_ENV === "production"
    ? "https://api.cashfree.com/pg"
    : "https://sandbox.cashfree.com/pg";

function amountMatches(value: unknown, expected: number): boolean {
  const amount = Number(value);
  return Number.isFinite(amount) && Math.round(amount * 100) === Math.round(expected * 100);
}

async function decrementConfirmedInventory(
  db: Awaited<ReturnType<typeof getDb>>,
  booking: Document,
): Promise<boolean> {
  const roomId = String(booking.roomId || "");
  if (!roomId) return false;

  const propertyId = booking.hotelId || booking.homestayId;
  if (!propertyId) return false;
  const propertyObjectId = ObjectId.isValid(String(propertyId))
    ? new ObjectId(String(propertyId))
    : null;
  const propertyIdValue = propertyObjectId || propertyId;
  const preferredCollection =
    booking.propertySource === "ownerproperties"
      ? ["ownerproperties", "hotels", "homestays"]
      : [booking.hotelId ? "hotels" : "homestays", "ownerproperties"];
  const units = Math.max(1, Number(booking.rooms || booking.roomsCount) || 1);

  for (const collectionName of preferredCollection) {
    const collection = db.collection(collectionName);
    const property =
      (await collection.findOne({ _id: propertyIdValue as unknown as ObjectId })) ||
      (await collection.findOne({ _id: String(propertyId) as unknown as ObjectId }));
    if (!property) continue;
    if (roomId === "__property__") {
      if (!Number.isFinite(Number(property.availability))) continue;
      const propertyResult = await collection.updateOne(
        { _id: property._id, availability: { $gte: units } },
        { $inc: { availability: -units } },
      );
      if (propertyResult.modifiedCount > 0) return true;
      continue;
    }
    if (!Array.isArray(property.rooms)) continue;
    const room = property.rooms.find((candidate: Record<string, unknown>) =>
      [candidate.id, candidate._id, candidate.roomId].some(
        (candidateId) => candidateId != null && String(candidateId) === roomId,
      ),
    );
    if (!room || !Number.isFinite(Number(room.availability))) continue;
    const roomKey = room.id != null ? "id" : room._id != null ? "_id" : "roomId";
    const roomValue = room[roomKey];
    const result = await collection.updateOne(
      {
        _id: property._id,
        rooms: { $elemMatch: { [roomKey]: roomValue, availability: { $gte: units } } },
      },
      { $inc: { "rooms.$.availability": -units } },
    );
    if (result.modifiedCount > 0) return true;
  }
  return false;
}

export async function POST(request: Request) {
  try {
    const { bookingId } = await request.json();
    if (!bookingId || !ObjectId.isValid(bookingId)) {
      return NextResponse.json({ error: "Valid booking ID is required" }, { status: 400 });
    }

    const db = await getDb();
    const bookings = db.collection("bookings");
    const booking = await bookings.findOne({ _id: new ObjectId(bookingId) });

    if (!booking?.cashfreeOrderId) {
      return NextResponse.json({ error: "Payment order not found" }, { status: 404 });
    }

    const appId = process.env.CASHFREE_APP_ID;
    const secretKey = process.env.CASHFREE_SECRET_KEY;

    if (booking.cashfreeOrderId.startsWith("DEV_")) {
      if (process.env.NODE_ENV !== "production") {
        if (!amountMatches(booking.cashfreeOrderAmount, Number(booking.amountToPay))) {
          return NextResponse.json({ error: "Simulated order amount does not match booking." }, { status: 409 });
        }
        const transitioned = await bookings.findOneAndUpdate(
          { _id: new ObjectId(bookingId), paymentStatus: "pending", bookingStatus: "pending" },
          {
            $set: {
              paymentStatus: "paid",
              bookingStatus: "confirmed",
              paymentGateway: "cashfree_simulated",
              paymentId: booking.cashfreeOrderId,
              paymentMethod: "simulated",
              paidAt: new Date(),
              inventoryApplied: false,
              updatedAt: new Date(),
            },
          },
          { returnDocument: "after" },
        );

        if (transitioned) {
          const inventoryApplied = await decrementConfirmedInventory(db, transitioned);
          await bookings.updateOne(
            { _id: new ObjectId(bookingId), inventoryApplied: false },
            { $set: { inventoryApplied, inventoryUpdatedAt: new Date() } },
          );
          try {
            await enqueueBookingConfirmedNotifications(bookingId, { database: db });
            await new NotificationProcessor({ database: db }).processBatch({ batchSize: 5 });
          } catch (queueErr) {
            console.error("Error enqueuing simulated booking notifications:", queueErr);
          }
          try {
            await emitBookingConfirmedFromDoc(transitioned);
          } catch (ownerNotifyErr) {
            console.error("Owner notification emit failed (simulated):", ownerNotifyErr);
          }
          try {
            await emitTravellerPaymentReceivedFromDoc(
              transitioned as unknown as Record<string, unknown>
            );
          } catch (travellerNotifyErr) {
            console.error("Traveller payment notification emit failed (simulated):", travellerNotifyErr);
          }
        }

        return NextResponse.json({ status: "PAID" });
      }

      return NextResponse.json({ error: "Cashfree credentials are not configured" }, { status: 500 });
    }
    if (!appId || !secretKey) {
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
      console.error("Cashfree payment verification failed", order);
      return NextResponse.json({ error: "Could not verify payment" }, { status: 502 });
    }

    if (
      order.order_status === "PAID" &&
      order.order_currency === "INR" &&
      amountMatches(order.order_amount, Number(booking.cashfreeOrderAmount)) &&
      amountMatches(booking.cashfreeOrderAmount, Number(booking.amountToPay))
    ) {
      const paymentsResponse = await fetch(`${cashfreeBaseUrl}/orders/${encodeURIComponent(booking.cashfreeOrderId)}/payments`, {
        headers: {
          "x-client-id": appId,
          "x-client-secret": secretKey,
          "x-api-version": "2023-08-01",
        },
      });
      const payments = await paymentsResponse.json();
      const successfulPayment = Array.isArray(payments)
        ? payments.find((payment: { payment_status?: string; payment_amount?: number; payment_currency?: string }) =>
            payment.payment_status === "SUCCESS" &&
            payment.payment_currency === "INR" &&
            amountMatches(payment.payment_amount, Number(booking.cashfreeOrderAmount)),
          )
        : undefined;
      if (!successfulPayment) {
        return NextResponse.json({ error: "The successful payment amount could not be verified." }, { status: 409 });
      }

      const transitioned = await bookings.findOneAndUpdate(
        { _id: new ObjectId(bookingId), paymentStatus: "pending", bookingStatus: "pending" },
        {
          $set: {
            paymentStatus: "paid",
            bookingStatus: "confirmed",
            paymentGateway: "cashfree",
            paymentId: successfulPayment.cf_payment_id?.toString() || booking.cashfreeOrderId,
            paymentMethod: successfulPayment.payment_group || "cashfree",
            paidAt: new Date(),
            inventoryApplied: false,
            updatedAt: new Date(),
          },
        },
        { returnDocument: "after" },
      );

      if (transitioned) {
        const inventoryApplied = await decrementConfirmedInventory(db, transitioned);
        await bookings.updateOne(
          { _id: new ObjectId(bookingId), inventoryApplied: false },
          { $set: { inventoryApplied, inventoryUpdatedAt: new Date() } },
        );
        try {
          await enqueueBookingConfirmedNotifications(bookingId, { database: db });
          await new NotificationProcessor({ database: db }).processBatch({ batchSize: 5 });
        } catch (queueErr) {
          console.error("Error enqueuing booking notifications on Cashfree verify:", queueErr);
        }
        try {
          await emitBookingConfirmedFromDoc(transitioned);
        } catch (ownerNotifyErr) {
          console.error("Owner notification emit failed (cashfree):", ownerNotifyErr);
        }
        try {
          await emitTravellerPaymentReceivedFromDoc(
            transitioned as unknown as Record<string, unknown>
          );
        } catch (travellerNotifyErr) {
          console.error("Traveller payment notification emit failed (cashfree):", travellerNotifyErr);
        }
      }

      return NextResponse.json({ status: "PAID" });
    }

    if (order.order_status === "PAID") {
      return NextResponse.json({ error: "Cashfree's paid amount does not match the booking." }, { status: 409 });
    }

    // Genuine gateway failure states notify the owner (deduped per order).
    if (["FAILED", "EXPIRED", "CANCELLED"].includes(String(order.order_status || "").toUpperCase())) {
      try {
        const { resolveBookingOwner } = await import("@/lib/owner-notifications/recipient-resolver");
        const { recordOwnerEventSafely } = await import("@/lib/owner-notifications/notification-service");
        const resolution = await resolveBookingOwner(bookingId);
        if (resolution.ok && resolution.recipient) {
          await recordOwnerEventSafely({
            eventType: "PAYMENT_FAILED",
            eventId: `${bookingId}:payment-failed:${booking.cashfreeOrderId}:${order.order_status}`,
            ownerId: resolution.recipient.ownerId,
            propertyId: (booking.propertyId || booking.hotelId || booking.homestayId)?.toString() || null,
            bookingId,
            paymentId: String(booking.cashfreeOrderId),
            payload: {
              bookingReference: booking.bookingReference || bookingId,
              propertyName: booking.propertyName || booking.hotelName || booking.homestayName,
              paymentReference: String(booking.cashfreeOrderId),
              paymentStatus: String(order.order_status),
              dateTime: new Date().toISOString(),
            },
          });
        }
      } catch (notifyErr) {
        console.error("Owner payment-failed notification emit failed:", notifyErr);
      }
      try {
        await emitTravellerPaymentFailedFromDoc(
          booking as unknown as Record<string, unknown>,
          String(order.order_status)
        );
      } catch (travellerNotifyErr) {
        console.error("Traveller payment-failed notification emit failed:", travellerNotifyErr);
      }
    }

    return NextResponse.json({ status: order.order_status || "PENDING" });
  } catch (error) {
    console.error("Cashfree payment verification failed", error);
    return NextResponse.json({ error: "Payment verification failed" }, { status: 500 });
  }
}
