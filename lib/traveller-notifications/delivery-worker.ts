/**
 * Traveller Email Notification System — delivery worker.
 *
 * A dedicated worker (separate from the owner worker) that:
 *   1. recovers crashed leases,
 *   2. promotes due scheduled notifications,
 *   3. atomically claims eligible deliveries,
 *   4. renders and dispatches via the existing SMTP transport, and
 *   5. applies the approved retry policy with classification.
 *
 * It never performs its own rendering of subject/body from scratch — it uses the
 * persisted subject and the shared renderer so what is stored is what is sent.
 */
import {
  claimNextEligibleDelivery,
  ensureTravellerNotificationIndexes,
  findDueScheduledNotifications,
  markNotificationStatus,
  queueNotificationForDelivery,
  recoverStaleDeliveries,
  updateDeliveryOutcome,
} from "./persistence";
import { computeUpcomingCheckoutTime } from "./scheduler";
import { renderTravellerNotificationEmail } from "./templates/renderer";
import { classifySmtpError, computeRetryDecision } from "./retry-policy";
import { sendTravellerMail } from "./transport";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import type { TravellerNotificationRecord } from "./types";

const PROCESSING_LEASE_MS = 5 * 60_000;

/** Grace window (ms) between stored and recomputed reminder times. */
const SCHEDULE_MATCH_TOLERANCE_MS = 60_000;

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value as string);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * §6 — re-validates an upcoming-checkout reminder against the CURRENT booking
 * state immediately before SMTP delivery. Scheduling-time checks are not
 * enough: a delayed cron run (or a booking changed after scheduling) must never
 * send an outdated reminder.
 *
 * Returns the suppression reason when the reminder is no longer valid, or null
 * when it may still be delivered.
 */
async function staleUpcomingCheckoutReason(
  notification: TravellerNotificationRecord & { _id?: ObjectId }
): Promise<string | null> {
  const bookingId = notification.bookingId;
  if (!bookingId) return "BOOKING_MISSING";

  const db = await getDb();
  const booking = await db.collection("bookings").findOne({
    _id: ObjectId.isValid(bookingId) ? new ObjectId(bookingId) : (bookingId as never),
  });
  if (!booking) return "BOOKING_NOT_FOUND";

  if (String(booking.bookingStatus || "").toLowerCase() === "cancelled") {
    return "BOOKING_CANCELLED";
  }
  if (booking.stayStatus === "CHECKED_OUT") return "ALREADY_CHECKED_OUT";

  const checkout = toDate(booking.checkout ?? booking.checkOut);
  if (!checkout) return "CHECKOUT_MISSING";

  // The scheduled reminder must still match the current checkout time; a changed
  // date/time means this reminder is obsolete even if a reschedule hook missed it.
  const expected = computeUpcomingCheckoutTime(checkout);
  const stored = toDate(notification.scheduledAt);
  if (
    expected &&
    stored &&
    Math.abs(expected.getTime() - stored.getTime()) > SCHEDULE_MATCH_TOLERANCE_MS
  ) {
    return "BOOKING_DATES_CHANGED";
  }

  // The checkout moment has already passed — never send a "2h before checkout" email.
  if (Date.now() >= checkout.getTime()) return "CHECKOUT_TIME_PASSED";

  // The guest must still be reachable.
  if (!notification.travellerEmail) return "RECIPIENT_INELIGIBLE";

  return null;
}

export interface DeliveryWorkerResult {
  processed: number;
  accepted: number;
  retried: number;
  permanentlyFailed: number;
  suppressed: number;
  scheduledPromoted: number;
  staleRecovered: number;
}

/**
 * Runs one delivery cycle. Safe to invoke on a schedule (cron) or from a route.
 */
export async function runTravellerDeliveryCycle(
  maxDeliveries = 25
): Promise<DeliveryWorkerResult> {
  await ensureTravellerNotificationIndexes();

  const staleRecovered = await recoverStaleDeliveries();

  // Promote due scheduled notifications into the queue.
  const due = await findDueScheduledNotifications(maxDeliveries);
  for (const notification of due) {
    await queueNotificationForDelivery(notification._id!);
  }

  let accepted = 0;
  let retried = 0;
  let permanentlyFailed = 0;
  let suppressed = 0;
  let processed = 0;

  for (let i = 0; i < maxDeliveries; i += 1) {
    const claimed = await claimNextEligibleDelivery(PROCESSING_LEASE_MS);
    if (!claimed) break;
    processed += 1;

    const { delivery, notification } = claimed;

    // §6 — delivery-time eligibility revalidation. A scheduled reminder must be
    // re-checked against the CURRENT booking state immediately before sending,
    // so a delayed cron run can never deliver an outdated checkout reminder.
    if (notification.eventType === "TRAVELLER_UPCOMING_CHECKOUT") {
      const staleReason = await staleUpcomingCheckoutReason(notification);
      if (staleReason) {
        suppressed += 1;
        await updateDeliveryOutcome(delivery._id!, delivery.claimToken!, {
          status: "SUPPRESSED",
          lastErrorCode: staleReason,
        });
        await markNotificationStatus(
          notification._id!.toString(),
          "SUPPRESSED",
          staleReason
        );
        continue;
      }
    }

    // Render the persisted payload (subject is already stored to match what a
    // user would see and to keep deduplication honest).
    const rendered = renderTravellerNotificationEmail(
      notification.eventType,
      notification.validatedPayload
    );
    const subject = notification.subject || rendered.subject;

    const result = await sendTravellerMail({
      to: delivery.recipient,
      subject,
      html: rendered.html,
      text: rendered.text,
    });

    if (result.success) {
      accepted += 1;
      await updateDeliveryOutcome(delivery._id!, delivery.claimToken!, {
        status: "SMTP_ACCEPTED",
        smtpMessageId: result.messageId || null,
        acceptedAt: new Date(),
      });
      await markNotificationStatus(notification._id!.toString(), "SMTP_ACCEPTED");
      continue;
    }

    const classified = classifySmtpError(result.error as { code?: string; message?: string });
    const decision = computeRetryDecision({
      attemptCount: delivery.attemptCount,
      retryable: classified.retryable,
      rateLimited: classified.rateLimited,
    });

    if (decision.retry && decision.nextAttemptAt) {
      retried += 1;
      await updateDeliveryOutcome(delivery._id!, delivery.claimToken!, {
        status: "RETRY_SCHEDULED",
        nextAttemptAt: decision.nextAttemptAt,
        lastErrorCode: classified.code,
        lastErrorMessage: (result.error as { message?: string })?.message || null,
      });
    } else {
      permanentlyFailed += 1;
      await updateDeliveryOutcome(delivery._id!, delivery.claimToken!, {
        status: "PERMANENTLY_FAILED",
        lastErrorCode: classified.code,
        lastErrorMessage: (result.error as { message?: string })?.message || null,
      });
      await markNotificationStatus(
        notification._id!.toString(),
        "PERMANENTLY_FAILED",
        classified.code
      );
    }
  }

  return {
    processed,
    accepted,
    retried,
    permanentlyFailed,
    suppressed,
    scheduledPromoted: due.length,
    staleRecovered,
  };
}
