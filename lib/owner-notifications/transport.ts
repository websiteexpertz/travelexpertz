/**
 * Owner Email Notification System — dedicated Nodemailer transport.
 *
 * This transport is intentionally separate from the existing website email
 * transport (lib/services/email.ts). It reads only OWNER_NOTIFICATION_* variables,
 * validates that the authorised sender is partners@yatraexpertz.com, and never
 * falls back to the existing website mailbox.
 */
import nodemailer, { Transporter } from "nodemailer";
import {
  OWNER_NOTIFICATION_SENDER_EMAIL,
  OWNER_NOTIFICATION_SENDER_NAME,
} from "./event-types";

let cachedTransport: Transporter | null = null;

export interface OwnerTransportConfig {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  pass: string;
  from: string;
  replyTo: string | null;
}

export class OwnerNotificationTransportError extends Error {}

export function isOwnerNotificationSmtpConfigured(): boolean {
  const host = process.env.OWNER_NOTIFICATION_SMTP_HOST;
  const port = Number(process.env.OWNER_NOTIFICATION_SMTP_PORT);
  const secure = process.env.OWNER_NOTIFICATION_SMTP_SECURE;
  const user = process.env.OWNER_NOTIFICATION_SMTP_USER;
  const pass = process.env.OWNER_NOTIFICATION_SMTP_PASS;
  return Boolean(
    host &&
      Number.isInteger(port) &&
      port > 0 &&
      port <= 65535 &&
      (secure === "true" || secure === "false") &&
      user &&
      pass
  );
}

/**
 * Delivery must remain disabled until the new mailbox and the approved test
 * recipient have been verified by the business.
 */
export function isOwnerNotificationDeliveryEnabled(): boolean {
  return (
    process.env.OWNER_EMAIL_NOTIFICATIONS_ENABLED === "true" &&
    isOwnerNotificationSmtpConfigured()
  );
}

export function isOwnerNotificationTestMode(): boolean {
  return process.env.OWNER_NOTIFICATION_TEST_MODE === "true";
}

export function getOwnerNotificationSender(): string {
  const configured = process.env.OWNER_NOTIFICATION_FROM?.trim();
  const fallback = `${OWNER_NOTIFICATION_SENDER_NAME} <${OWNER_NOTIFICATION_SENDER_EMAIL}>`;
  const from = configured || fallback;

  // The authorised sender address must always be partners@yatraexpertz.com.
  const match = from.match(/<([^>]+)>/);
  const address = (match ? match[1] : from).trim().toLowerCase();
  if (address !== OWNER_NOTIFICATION_SENDER_EMAIL) {
    throw new OwnerNotificationTransportError(
      `Owner notification sender must be ${OWNER_NOTIFICATION_SENDER_EMAIL} (received: ${address})`
    );
  }
  return from;
}

export function getOwnerNotificationReplyTo(): string | null {
  const configured = process.env.OWNER_NOTIFICATION_REPLY_TO?.trim();
  return configured || null;
}

export function getOwnerNotificationTimezone(): string {
  return process.env.OWNER_NOTIFICATION_TIMEZONE?.trim() || "Asia/Kolkata";
}

/**
 * Resolves the effective recipient for a notification, applying the approved
 * test-mode override. Fails closed (returns null) when test mode is on but no
 * test recipient has been configured.
 */
export function resolveEffectiveRecipient(
  ownerEmail: string
): { recipient: string; isTest: boolean; subjectPrefix: string } | null {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(ownerEmail || "")) return null;

  if (isOwnerNotificationTestMode()) {
    const testRecipient = process.env.OWNER_NOTIFICATION_TEST_RECIPIENT?.trim();
    if (!testRecipient || !emailRegex.test(testRecipient)) {
      // Fail closed: never send a real owner email from a test environment.
      return null;
    }
    return { recipient: testRecipient, isTest: true, subjectPrefix: "[TEST] " };
  }

  return { recipient: ownerEmail, isTest: false, subjectPrefix: "" };
}

export function getOwnerNotificationConfig(): OwnerTransportConfig {
  const host = process.env.OWNER_NOTIFICATION_SMTP_HOST;
  const port = Number(process.env.OWNER_NOTIFICATION_SMTP_PORT);
  const secureValue = process.env.OWNER_NOTIFICATION_SMTP_SECURE;
  const user = process.env.OWNER_NOTIFICATION_SMTP_USER;
  const pass = process.env.OWNER_NOTIFICATION_SMTP_PASS;

  if (
    !host ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535 ||
    (secureValue !== "true" && secureValue !== "false") ||
    !user ||
    !pass
  ) {
    throw new OwnerNotificationTransportError(
      "Owner notification SMTP configuration is invalid"
    );
  }

  return {
    host,
    port,
    secure: secureValue === "true",
    user,
    pass,
    from: getOwnerNotificationSender(),
    replyTo: getOwnerNotificationReplyTo(),
  };
}

export function getOwnerNotificationTransport(): Transporter {
  if (cachedTransport) return cachedTransport;

  const config = getOwnerNotificationConfig();

  cachedTransport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    requireTLS: !config.secure,
    auth: { user: config.user, pass: config.pass },
    pool: true,
    maxConnections: 3,
    maxMessages: 50,
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 30_000,
  });

  return cachedTransport;
}

/** Test-only helper. */
export function resetOwnerNotificationTransportForTests(): void {
  cachedTransport = null;
}

/**
 * Verifies the dedicated transport without sending an email.
 * Used by the health endpoint and the test suite.
 */
export async function verifyOwnerNotificationTransport(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    if (!isOwnerNotificationSmtpConfigured()) {
      return { ok: false, error: "OWNER_NOTIFICATION_SMTP_CONFIGURATION_MISSING" };
    }
    const transport = getOwnerNotificationTransport();
    await transport.verify();
    return { ok: true };
  } catch (error: unknown) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "TRANSPORT_VERIFY_FAILED",
    };
  }
}
