/**
 * Traveller Email Notification System — duplicate prevention.
 *
 * Deduplication keys are built from the event type plus the stable identifier of
 * the underlying business transition (never the event type alone, so genuine
 * future notifications of the same type are still delivered).
 */
import { createHash } from "crypto";

export interface DeduplicationInput {
  eventType: string;
  /** Stable identifier of the underlying event (booking id, transaction id, auth event id ...). */
  eventId: string;
  /** Optional discriminator for events that legitimately repeat (reminder window, revision). */
  discriminator?: string | null;
}

export function buildDeduplicationKey(input: DeduplicationInput): string {
  const parts = [input.eventType, input.eventId, input.discriminator || ""].join("|");
  return createHash("sha256").update(parts).digest("hex");
}

/**
 * Logical key used for suspicious-login detection and cooldown windows.
 * Deliberately separate from the deduplication key.
 */
export function buildCooldownKey(eventType: string, subjectId: string): string {
  return `${eventType}:${subjectId}`;
}
