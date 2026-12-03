/**
 * Owner Email Notification System — scheduled notification infrastructure.
 *
 * Two responsibilities:
 *   1. Promote due SCHEDULED notifications into the delivery queue.
 *   2. Provide reminder-time calculation + cancellation helpers so integration
 *      hooks can persist reminders and cancel them when the underlying entity
 *      changes (e.g. a cancelled booking must not produce arrival reminders).
 *
 * Recurring reminder generation is gated behind OWNER_NOTIFICATION_SCHEDULER_ENABLED
 * because the proposed thresholds require business approval before activation.
 */
import {
  cancelScheduledNotifications,
  findDueScheduledNotifications,
  queueNotificationForDelivery,
} from "./persistence";
import { recordOwnerEventSafely } from "./notification-service";
import { getOwnerNotificationDefinition } from "./registry";

export interface SchedulerRunSummary {
  promoted: number;
  generated: number;
  generatorsEnabled: boolean;
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const parsed = new Date(value as string);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/** Promotes every due scheduled notification into the delivery queue. */
export async function promoteDueScheduledNotifications(
  limit = 100
): Promise<number> {
  const due = await findDueScheduledNotifications(limit);
  let promoted = 0;
  for (const notification of due) {
    await queueNotificationForDelivery(notification._id!);
    promoted += 1;
  }
  return promoted;
}

/**
 * Computes reminder times for a booking from its authoritative check-in and
 * check-out timestamps. Returns null for a reminder when the source date is
 * unavailable — reminders are never invented.
 */
export function computeBookingReminderTimes(booking: {
  checkin?: unknown;
  checkout?: unknown;
}): {
  upcomingCheckIn: Date | null;
  todayCheckIn: Date | null;
  upcomingCheckOut: Date | null;
  todayCheckOut: Date | null;
} {
  const checkin = toDate(booking.checkin);
  const checkout = toDate(booking.checkout);

  const at8amIst = (date: Date): Date => {
    // 8:00 AM Asia/Kolkata expressed in UTC.
    const istOffsetMs = 5.5 * 60 * 60 * 1000;
    const shifted = new Date(date.getTime() + istOffsetMs);
    shifted.setUTCHours(8, 0, 0, 0);
    return new Date(shifted.getTime() - istOffsetMs);
  };

  return {
    upcomingCheckIn: checkin
      ? new Date(checkin.getTime() - 24 * 60 * 60 * 1000)
      : null,
    todayCheckIn: checkin ? at8amIst(checkin) : null,
    upcomingCheckOut: checkout
      ? new Date(checkout.getTime() - 24 * 60 * 60 * 1000)
      : null,
    todayCheckOut: checkout ? at8amIst(checkout) : null,
  };
}

/**
 * Schedules booking arrival/departure reminders for an owner. Safe to call
 * multiple times: each reminder has a deterministic dedup discriminator so
 * rescheduling never produces duplicate emails.
 */
export async function scheduleBookingReminders(input: {
  ownerId: string;
  bookingId: string;
  propertyId?: string | null;
  checkin?: unknown;
  checkout?: unknown;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const times = computeBookingReminderTimes({
    checkin: input.checkin,
    checkout: input.checkout,
  });

  const reminders: Array<{ eventType: string; at: Date | null }> = [
    { eventType: "BOOKING_UPCOMING_CHECKIN", at: times.upcomingCheckIn },
    { eventType: "BOOKING_TODAY_CHECKIN", at: times.todayCheckIn },
    { eventType: "BOOKING_UPCOMING_CHECKOUT", at: times.upcomingCheckOut },
    { eventType: "BOOKING_TODAY_CHECKOUT", at: times.todayCheckOut },
  ];

  for (const reminder of reminders) {
    if (!reminder.at) continue;
    if (reminder.at.getTime() <= Date.now()) continue;
    const definition = getOwnerNotificationDefinition(reminder.eventType);
    if (!definition?.enabled) continue;

    await recordOwnerEventSafely({
      eventType: reminder.eventType,
      eventId: `${input.bookingId}:${reminder.eventType}`,
      ownerId: input.ownerId,
      propertyId: input.propertyId ?? null,
      bookingId: input.bookingId,
      payload: input.payload,
      scheduledAt: reminder.at,
    });
  }
}

/** Cancels arrival/departure reminders when a booking is cancelled. */
export async function cancelBookingReminders(
  bookingId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications({ bookingId }, reason);
}

/** Cancels deal expiry reminders when a deal is paused or its expiry changes. */
export async function cancelDealReminders(
  dealId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications({ dealId }, reason);
}

/** Cancels scheduled reminders for a property (e.g. property unpublished). */
export async function cancelPropertyReminders(
  propertyId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications({ propertyId }, reason);
}

/**
 * Runs the scheduler sweep. Recurring reminder GENERATION stays disabled until
 * the business approves the proposed reminder thresholds; promotion of already
 * persisted reminders always runs.
 */
export async function runOwnerNotificationScheduler(
  limit = 100
): Promise<SchedulerRunSummary> {
  const promoted = await promoteDueScheduledNotifications(limit);
  const generatorsEnabled = process.env.OWNER_NOTIFICATION_SCHEDULER_ENABLED === "true";

  // Recurring generators (booking reminders, deal expiry, monthly reports) are
  // intentionally not auto-activated here. They must first be persisted by the
  // relevant domain integration hook and approved by the business.
  return { promoted, generated: 0, generatorsEnabled };
}

/**
 * Schedules DEAL_EXPIRING_SOON (48h before booking validity ends) and
 * DEAL_EXPIRED (at bookingEndAt) for a published deal. Deterministic eventIds
 * make rescheduling idempotent; cancelDealReminders clears them on pause.
 */
export async function scheduleDealExpiryReminders(input: {
  ownerId: string;
  dealId: string;
  propertyId?: string | null;
  bookingEndAt?: unknown;
  payload?: Record<string, unknown>;
}): Promise<void> {
  const endAt = toDate(input.bookingEndAt);
  if (!endAt) return;

  const reminders: Array<{ eventType: string; at: Date }> = [
    { eventType: "DEAL_EXPIRING_SOON", at: new Date(endAt.getTime() - 48 * 60 * 60 * 1000) },
    { eventType: "DEAL_EXPIRED", at: endAt },
  ];

  for (const reminder of reminders) {
    if (reminder.at.getTime() <= Date.now()) continue;
    const definition = getOwnerNotificationDefinition(reminder.eventType);
    if (!definition?.enabled) continue;

    await recordOwnerEventSafely({
      eventType: reminder.eventType,
      eventId: `${input.dealId}:${reminder.eventType}:${endAt.toISOString()}`,
      ownerId: input.ownerId,
      propertyId: input.propertyId ?? null,
      dealId: input.dealId,
      payload: input.payload,
      scheduledAt: reminder.at,
    });
  }
}
