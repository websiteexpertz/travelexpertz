/**
 * Traveller Email Notification System — payload validation & sanitisation.
 *
 * Payloads are ALWAYS server-authored (spec §16): the fields required to render
 * a given notification are supplied by the domain integration, never trusted
 * from a frontend caller. Validation is therefore a defensive contract check
 * that also strips dangerous values before they reach persistence or rendering.
 */
import type { TravellerNotificationEvent } from "./event-types";

export interface PayloadValidationResult {
  valid: boolean;
  errors: string[];
  payload: Record<string, unknown>;
}

/** Per-event payload identifiers that must be present when supplied. */
const REQUIRED_FIELDS: Partial<Record<TravellerNotificationEvent, string[]>> = {
  TRAVELLER_BOOKING_CONFIRMATION: ["bookingReference"],
  TRAVELLER_BOOKING_VOUCHER: ["bookingReference"],
  TRAVELLER_BOOKING_CANCELLED: ["bookingReference"],
  TRAVELLER_BOOKING_RESCHEDULED: ["bookingReference"],
  TRAVELLER_CHECKIN_REMINDER_48H: ["bookingReference"],
  TRAVELLER_CHECKIN_REMINDER_24H: ["bookingReference"],
  TRAVELLER_CHECKIN_REMINDER_2H: ["bookingReference"],
  TRAVELLER_FINAL_INVOICE: ["bookingReference"],
  TRAVELLER_BOOKING_PENDING: ["bookingReference"],
  TRAVELLER_ADVANCE_PAYMENT_RECEIVED: ["bookingReference"],
  TRAVELLER_FULL_PAYMENT_RECEIVED: ["bookingReference"],
  TRAVELLER_REMAINING_PAYMENT_RECEIVED: ["bookingReference"],
  TRAVELLER_PAYMENT_FAILED: ["bookingReference"],
  TRAVELLER_PAYMENT_PENDING: ["bookingReference"],
  TRAVELLER_CANCELLATION_REQUESTED: ["bookingReference"],
  TRAVELLER_REFUND_INITIATED: ["bookingReference"],
  TRAVELLER_REFUND_COMPLETED: ["bookingReference"],
  TRAVELLER_CHECKIN_SUCCESS: ["bookingReference"],
  TRAVELLER_STAY_COMPLETED: ["bookingReference"],
  TRAVELLER_REVIEW_SUBMITTED: ["reviewId"],
  TRAVELLER_REVIEW_PUBLISHED: ["reviewId"],
  TRAVELLER_REVIEW_REJECTED: ["reviewId"],
  TRAVELLER_SUPPORT_TICKET_CREATED: ["ticketNumber"],
  TRAVELLER_SUPPORT_TICKET_RESPONSE: ["ticketNumber"],
  TRAVELLER_SUPPORT_TICKET_RESOLVED: ["ticketNumber"],
};

const MAX_FIELD_LENGTH = 2000;

/**
 * Sanitises a server-authored payload: drops undefined/null, trims strings,
 * caps length and rejects non-primitive values that could carry unexpected
 * structure into the renderer.
 */
export function sanitizePayload(
  payload: Record<string, unknown> | undefined
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!payload) return out;

  for (const [key, value] of Object.entries(payload)) {
    if (value === null || value === undefined) continue;
    if (typeof value === "string") {
      out[key] = value.trim().slice(0, MAX_FIELD_LENGTH);
    } else if (typeof value === "number" || typeof value === "boolean") {
      out[key] = value;
    } else if (value instanceof Date) {
      out[key] = value.toISOString();
    }
    // Objects/arrays are intentionally ignored — payloads are flat scalar maps.
  }
  return out;
}

export function validateTravellerNotificationPayload(
  eventType: string,
  payload: Record<string, unknown> | undefined
): PayloadValidationResult {
  const sanitized = sanitizePayload(payload);
  const errors: string[] = [];

  const required = REQUIRED_FIELDS[eventType as TravellerNotificationEvent] || [];
  for (const field of required) {
    const value = sanitized[field];
    if (value === undefined || String(value).trim() === "") {
      errors.push(`missing_${field}`);
    }
  }

  return { valid: errors.length === 0, errors, payload: sanitized };
}
