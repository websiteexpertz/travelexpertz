/**
 * Traveller Email Notification System — scheduled notification infrastructure.
 *
 * Responsibilities:
 *   1. Promote due SCHEDULED notifications into the delivery queue.
 *   2. Provide reminder-time calculation + cancellation helpers so integration
 *      hooks can persist reminders and cancel them when the underlying entity
 *      changes (e.g. a cancelled booking must not produce a checkout reminder).
 *
 * Recurring reminder GENERATION stays disabled until the business approves the
 * proposed reminder thresholds; promotion of already-persisted reminders always
 * runs. This mirrors the owner notification scheduler.
 */
import {
  cancelScheduledNotifications,
  findDueScheduledNotifications,
  queueNotificationForDelivery,
} from "./persistence";

export interface TravellerSchedulerRunSummary {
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
export async function promoteDueScheduledNotifications(limit = 100): Promise<number> {
  const due = await findDueScheduledNotifications(limit);
  let promoted = 0;
  for (const notification of due) {
    await queueNotificationForDelivery(notification._id!);
    promoted += 1;
  }
  return promoted;
}

/**
 * Runs the scheduler sweep. Recurring reminder GENERATION stays disabled until
 * the business approves the proposed reminder thresholds.
 */
export async function runTravellerNotificationScheduler(
  limit = 100
): Promise<TravellerSchedulerRunSummary> {
  const promoted = await promoteDueScheduledNotifications(limit);
  const generatorsEnabled =
    process.env.TRAVELLER_NOTIFICATION_SCHEDULER_ENABLED === "true";
  return { promoted, generated: 0, generatorsEnabled };
}

/** Cancels pending scheduled traveller notifications matching a filter. */
export async function cancelTravellerScheduledNotifications(
  filter: Record<string, unknown>,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications(filter, reason);
}

/** Lead time for the traveller upcoming-checkout reminder (2 hours before checkout). */
export const TRAVELLER_UPCOMING_CHECKOUT_LEAD_MS = 2 * 60 * 60 * 1000;

/** Delay between the original review invitation and its traveller reminder (72 hours). */
export const TRAVELLER_REVIEW_REMINDER_DELAY_MS = 72 * 60 * 60 * 1000;

/**
 * Computes the traveller upcoming-checkout reminder time (2h before checkout).
 * This is traveller-specific and does NOT affect the owner checkout reminders.
 */
export function computeUpcomingCheckoutTime(checkout: unknown): Date | null {
  const date = toDate(checkout);
  if (!date) return null;
  return new Date(date.getTime() - TRAVELLER_UPCOMING_CHECKOUT_LEAD_MS);
}

/**
 * Computes the traveller review reminder time (72h after the actual recorded
 * review-invitation timestamp — never merely the stay completion time).
 */
export function computeReviewReminderTime(invitationAt: unknown): Date | null {
  const date = toDate(invitationAt);
  if (!date) return null;
  return new Date(date.getTime() + TRAVELLER_REVIEW_REMINDER_DELAY_MS);
}
