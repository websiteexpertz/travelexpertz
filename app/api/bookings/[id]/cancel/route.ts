import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { resolveLifecycleAuthUser } from "@/lib/services/stay-lifecycle";
import {
  getPublishedCancellationPolicy,
  normalizeBookingPolicySnapshot,
  resolveScheduledCheckInTimestamp,
  resolveCollectedAmount,
  evaluateCancellationCharges,
  SCHEDULED_CHECKIN_TIMEZONE,
  type CancellationRule,
} from "@/lib/services/cancellation-policy";
import { cancelPendingNotificationsForBooking } from "@/lib/services/notifications/queue";
import { handleBookingCancelledDocuments } from "@/lib/services/documents/generator";
import { emitBookingCancelledFromDoc } from "@/lib/owner-notifications/integrations";
import { emitTravellerBookingCancelledFromDoc, cancelTravellerBookingReminders } from "@/lib/traveller-notifications/integrations";

export const dynamic = "force-dynamic";

/**
 * POST /api/bookings/[id]/cancel
 *
 * Cancels a booking on behalf of the authenticated customer (or an admin).
 *
 * - Ownership is enforced against the authenticated session (never the body).
 * - Cancellation timing is evaluated against the scheduled check-in timestamp
 *   in the Asia/Kolkata timezone; cancellation at/after check-in is rejected.
 * - The cancellation charge is computed from the booking's immutable policy
 *   snapshot. Refunds are NOT applied — they require manual financial approval.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "A valid booking ID is required" }, { status: 400 });
    }

    const authUser = resolveLifecycleAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { error: "Authentication required to cancel a booking" },
        { status: 401 },
      );
    }

    const db = await getDb();
    const bookingsCollection = db.collection("bookings");
    const booking = await bookingsCollection.findOne({ _id: new ObjectId(id) });
    if (!booking) {
      return NextResponse.json({ error: "Booking not found" }, { status: 404 });
    }

    // Authorization: only the booking's customer or an administrator.
    const isAdmin = authUser.role === "admin";
    const isOwnerOfBooking =
      booking.userId && booking.userId.toString() === authUser.id.toString();
    if (!isAdmin && !isOwnerOfBooking) {
      return NextResponse.json(
        { error: "You are not authorized to cancel this booking" },
        { status: 403 },
      );
    }

    if (booking.bookingStatus === "cancelled") {
      return NextResponse.json({
        success: true,
        alreadyCancelled: true,
        bookingStatus: "cancelled",
        cancellation: booking.cancellation || null,
      });
    }

    // Resolve the accepted (snapshot) policy. Legacy bookings without a snapshot
    // must not be re-evaluated against the current policy — hand off to support.
    let rules: CancellationRule[] | null = null;
    let policyVersion: string | undefined;
    let policyId: string | undefined;
    const snapshot = normalizeBookingPolicySnapshot(booking);
    if (snapshot) {
      rules = snapshot.rules;
      policyVersion = snapshot.version;
      policyId = snapshot.policyId;
    } else {
      const published = await getPublishedCancellationPolicy(db);
      if (published) {
        // Only used to evaluate timing; legacy accepted terms remain unchanged.
        rules = published.cancellationRules;
        policyVersion = `published-${published.version}`;
        policyId = published._id ? String(published._id) : undefined;
      }
    }

    if (!rules || rules.length === 0) {
      return NextResponse.json(
        {
          error:
            "The applicable cancellation policy could not be determined. Please contact customer support.",
          code: "POLICY_UNAVAILABLE",
        },
        { status: 409 },
      );
    }

    const scheduledCheckIn = resolveScheduledCheckInTimestamp(
      booking.checkin || booking.checkIn,
      booking.checkinTime || booking.checkInTime,
    );
    const collectedAmount = resolveCollectedAmount(booking);
    const bookingAmount = Number(
      booking.totalPrice ?? booking.pricing?.totalPrice ?? 0,
    );

    const evaluation = evaluateCancellationCharges({
      rules,
      scheduledCheckIn,
      bookingAmount,
      collectedAmount,
    });

    if (!evaluation.canCancel) {
      return NextResponse.json(
        {
          error:
            evaluation.reason ||
            "This booking can no longer be cancelled online.",
          code: "CANCELLATION_NOT_PERMITTED",
          timezone: SCHEDULED_CHECKIN_TIMEZONE,
          scheduledCheckIn: scheduledCheckIn ? scheduledCheckIn.toISOString() : null,
        },
        { status: 409 },
      );
    }

    const now = new Date();
    const cancellationRecord = {
      cancelledAt: now,
      cancelledBy: isAdmin ? "admin" : "customer",
      reason: "Customer cancellation request",
      // Immutable pointer to the terms the customer originally accepted.
      policyId: policyId || null,
      policyVersion: policyVersion || null,
      matchedRuleLabel: evaluation.matchedRule?.label || null,
      chargePercentage: evaluation.chargePercentage,
      chargeAmount: evaluation.chargeAmount,
      bookingAmount,
      hoursBeforeCheckIn: evaluation.hoursBeforeCheckIn,
      scheduledCheckIn: scheduledCheckIn ? scheduledCheckIn.toISOString() : null,
      timezone: SCHEDULED_CHECKIN_TIMEZONE,
      // Refunds are never applied automatically. This block is advisory only.
      refund: {
        reviewRequired: true,
        collectedAmount: evaluation.collectedAmount,
        advisoryRefundableAmount: evaluation.refundableCollectedAmount,
        note:
          "Refund requires manual financial approval; no automatic refund has been initiated.",
      },
    };

    await bookingsCollection.updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          bookingStatus: "cancelled",
          cancellation: cancellationRecord,
          updatedAt: now,
        },
      },
    );

    // Restore room availability for the cancelled booking.
    try {
      const isHotelBooking = !!booking.hotelId;
      const propertyId = booking.hotelId || booking.homestayId;
      if (propertyId && booking.roomId) {
        const collection = isHotelBooking
          ? db.collection("hotels")
          : db.collection("homestays");
        await collection.updateOne(
          { _id: new ObjectId(propertyId), "rooms.id": booking.roomId },
          { $inc: { "rooms.$.availability": 1 } },
        );
      }
    } catch (availabilityErr) {
      console.error("[Cancel API] Failed to restore room availability:", availabilityErr);
    }

    try {
      await cancelPendingNotificationsForBooking(id, db);
      await handleBookingCancelledDocuments(id, "Customer cancellation", db);
    } catch (cancelErr) {
      console.error("[Cancel API] Failed to cancel pending notifications:", cancelErr);
    }

    try {
      await emitBookingCancelledFromDoc(
        { ...booking, bookingStatus: "cancelled", cancellation: cancellationRecord },
        cancellationRecord.reason
      );
    } catch (ownerNotifyErr) {
      console.error("[Cancel API] Owner notification emit failed:", ownerNotifyErr);
    }

    try {
      await emitTravellerBookingCancelledFromDoc({
        ...booking,
        bookingStatus: "cancelled",
        cancellation: cancellationRecord,
      });
    } catch (travellerNotifyErr) {
      console.error("[Cancel API] Traveller notification emit failed:", travellerNotifyErr);
    }

    // A cancelled booking must never produce an upcoming-checkout reminder.
    try {
      await cancelTravellerBookingReminders(id, "Booking cancelled");
    } catch (travellerNotifyErr) {
      console.error("[Cancel API] Traveller reminder cancellation failed:", travellerNotifyErr);
    }

    return NextResponse.json({
      success: true,
      bookingStatus: "cancelled",
      cancellation: cancellationRecord,
      // Explicitly surfaced so clients never assume a refund was issued.
      refundInitiated: false,
    });
  } catch (error: unknown) {
    console.error("[Cancel API] Unexpected error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to cancel booking" },
      { status: 500 },
    );
  }
}
