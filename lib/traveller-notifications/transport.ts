/**
 * Traveller Email Notification System — transport.
 *
 * REUSES the existing traveller SMTP configuration (SMTP_* env vars) through the
 * existing pooled transporter in lib/services/email.ts. No new credentials, no
 * host/port/password/encryption changes (spec §17). The authorised sender is
 * enforced to be noreply@yatraexpertz.com and never falls back to partners@.
 */
import { getTransporter } from "../services/email";
import {
  TRAVELLER_NOTIFICATION_SENDER_EMAIL,
  TRAVELLER_NOTIFICATION_SENDER_NAME,
} from "./event-types";

export class TravellerNotificationTransportError extends Error {}

export interface TravellerMailAttachment {
  filename: string;
  content?: Buffer | string;
  path?: string;
  contentType?: string;
  cid?: string;
}

export function isTravellerNotificationTestMode(): boolean {
  return (
    process.env.TRAVELLER_NOTIFICATION_TEST_MODE === "true" ||
    process.env.NODE_ENV === "test"
  );
}

/** True when the shared SMTP_* transport has the minimum credentials configured. */
export function isTravellerNotificationSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
      process.env.SMTP_USER &&
      (process.env.SMTP_PASSWORD || process.env.SMTP_PASS)
  );
}

/**
 * Delivery is gated by the existing traveller email flag (BOOKING_EMAIL_ENABLED)
 * so traveller notification behaviour stays consistent with the current system.
 */
export function isTravellerNotificationDeliveryEnabled(): boolean {
  if (isTravellerNotificationTestMode()) {
    return process.env.BOOKING_EMAIL_ENABLED !== "false";
  }
  return process.env.BOOKING_EMAIL_ENABLED === "true";
}

export function getTravellerNotificationSender(): string {
  const fallback = `${TRAVELLER_NOTIFICATION_SENDER_NAME} <${TRAVELLER_NOTIFICATION_SENDER_EMAIL}>`;
  const from = process.env.TRAVELLER_NOTIFICATION_FROM?.trim() || fallback;

  const match = from.match(/<([^>]+)>/);
  const address = (match ? match[1] : from).trim().toLowerCase();
  if (address !== TRAVELLER_NOTIFICATION_SENDER_EMAIL) {
    throw new TravellerNotificationTransportError(
      `Traveller notification sender must be ${TRAVELLER_NOTIFICATION_SENDER_EMAIL} (received: ${address})`
    );
  }
  return from;
}

export function getTravellerNotificationReplyTo(): string | null {
  return process.env.TRAVELLER_NOTIFICATION_REPLY_TO?.trim() || null;
}

export function getTravellerNotificationTimezone(): string {
  return process.env.TRAVELLER_NOTIFICATION_TIMEZONE?.trim() || "Asia/Kolkata";
}

/**
 * Resolves the effective recipient, applying an approved test-mode override.
 * Fails closed (returns null) when test mode is on but no test recipient is set,
 * so a real traveller email is never sent from a test environment.
 */
export function resolveTravellerRecipient(
  travellerEmail: string
): { recipient: string; isTest: boolean; subjectPrefix: string } | null {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(travellerEmail || "")) return null;

  if (isTravellerNotificationTestMode()) {
    const testRecipient = process.env.TRAVELLER_NOTIFICATION_TEST_RECIPIENT?.trim();
    if (!testRecipient || !emailRegex.test(testRecipient)) return null;
    return { recipient: testRecipient, isTest: true, subjectPrefix: "[TEST] " };
  }
  return { recipient: travellerEmail, isTest: false, subjectPrefix: "" };
}

/**
 * Sends a rendered traveller email through the existing pooled SMTP transport.
 * Never throws to the caller's business flow; returns a structured result.
 */
export async function sendTravellerMail(options: {
  to: string;
  subject: string;
  html: string;
  text: string;
  attachments?: TravellerMailAttachment[];
}): Promise<{ success: boolean; messageId?: string; error?: unknown }> {
  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from: getTravellerNotificationSender(),
      to: options.to,
      replyTo: getTravellerNotificationReplyTo() || undefined,
      subject: options.subject,
      html: options.html,
      text: options.text,
      attachments: options.attachments,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    console.error("[traveller-notifications] SMTP dispatch failed:", error);
    return { success: false, error };
  }
}
