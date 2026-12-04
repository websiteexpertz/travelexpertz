/**
 * Traveller Email Notification System — retry policy.
 *
 * Approved retry schedule:
 *   attempt 1 -> immediate
 *   attempt 2 -> +1 minute
 *   attempt 3 -> +5 minutes
 *   attempt 4 -> +30 minutes
 *   attempt 5 -> +2 hours
 * with exponential backoff and jitter, respecting SMTP provider rate limits.
 *
 * This mirrors the owner retry policy but reads traveller-specific configuration;
 * it never changes owner retry settings.
 */

export const TRAVELLER_NOTIFICATION_MAX_ATTEMPTS_DEFAULT = 5;

/** Delay before the given attempt number (1-based) is retried. */
const RETRY_DELAYS_MS = [
  0, // attempt 1
  60_000, // attempt 2 -> 1 minute
  5 * 60_000, // attempt 3 -> 5 minutes
  30 * 60_000, // attempt 4 -> 30 minutes
  2 * 60 * 60_000, // attempt 5 -> 2 hours
];

export function getMaxAttempts(): number {
  const configured = Number(process.env.TRAVELLER_NOTIFICATION_MAX_ATTEMPTS);
  if (Number.isInteger(configured) && configured > 0 && configured <= 10) {
    return configured;
  }
  return TRAVELLER_NOTIFICATION_MAX_ATTEMPTS_DEFAULT;
}

export interface RetryDecisionInput {
  attemptCount: number;
  retryable: boolean;
  rateLimited?: boolean;
  /** True when the SMTP connection may have been accepted before it dropped. */
  uncertainDelivery?: boolean;
  /**
   * True for time-critical emails (password reset, verification). Expired
   * token emails and obsolete reminders must never be retried (spec §28).
   */
  expiresAt?: Date | null;
}

export interface RetryDecision {
  retry: boolean;
  nextAttemptAt?: Date;
  delayMs?: number;
  reason: string;
}

export function computeRetryDecision(input: RetryDecisionInput): RetryDecision {
  const maxAttempts = getMaxAttempts();

  if (input.uncertainDelivery) {
    // SMTP cannot guarantee exactly-once delivery: never silently duplicate.
    return { retry: false, reason: "DELIVERY_UNCERTAIN_REQUIRES_RECONCILIATION" };
  }

  if (!input.retryable) {
    return { retry: false, reason: "PERMANENT_FAILURE" };
  }

  if (input.expiresAt && input.expiresAt.getTime() <= Date.now()) {
    return { retry: false, reason: "DELIVERY_WINDOW_EXPIRED" };
  }

  if (input.attemptCount >= maxAttempts) {
    return { retry: false, reason: "MAX_ATTEMPTS_REACHED" };
  }

  if (input.rateLimited) {
    const delayMs = 2 * 60_000;
    return {
      retry: true,
      delayMs,
      nextAttemptAt: new Date(Date.now() + delayMs),
      reason: "RATE_LIMITED",
    };
  }

  const base = RETRY_DELAYS_MS[input.attemptCount] ?? RETRY_DELAYS_MS[RETRY_DELAYS_MS.length - 1];
  const jitter = Math.floor(Math.random() * Math.min(base * 0.2, 30_000));
  const delayMs = base + jitter;

  return {
    retry: true,
    delayMs,
    nextAttemptAt: new Date(Date.now() + delayMs),
    reason: "TRANSIENT_FAILURE",
  };
}

/**
 * Classifies an SMTP error into transient vs permanent, mirroring the existing
 * website transport classification so behaviour stays consistent.
 */
export function classifySmtpError(error: { code?: string; message?: string } | undefined): {
  retryable: boolean;
  rateLimited: boolean;
  permanent: boolean;
  code: string;
} {
  const message = (error?.message || "").toLowerCase();
  const code = error?.code || "";

  const permanentCodes = new Set([
    "EAUTH",
    "EENVELOPE",
    "EMESSAGE",
    "EACCES",
    "EINVAL",
    "ENOTFOUND",
  ]);

  const isAuth = code === "EAUTH" || message.includes("535");
  const isInvalidRecipient =
    message.includes("invalid recipient") ||
    message.includes("550 5.1.1") ||
    message.includes("recipient address rejected") ||
    message.includes("no such user");
  const isRateLimited =
    code === "ETIMEDOUT" ||
    message.includes("rate") ||
    message.includes("421") ||
    message.includes("450 4.7") ||
    message.includes("5.4.6") ||
    message.includes("unusual sending activity") ||
    message.includes("too many");

  if (isAuth) {
    return { retryable: false, rateLimited: false, permanent: true, code: "SMTP_AUTH_FAILED" };
  }
  if (isInvalidRecipient) {
    return { retryable: false, rateLimited: false, permanent: true, code: "INVALID_RECIPIENT" };
  }
  // Rate-limit/deferral responses must be retried even when they arrive with a
  // nominally "permanent" SMTP code such as EMESSAGE.
  if (isRateLimited) {
    return { retryable: true, rateLimited: true, permanent: false, code: "SMTP_RATE_LIMITED" };
  }
  if (permanentCodes.has(code)) {
    return { retryable: false, rateLimited: false, permanent: true, code: `SMTP_${code}` };
  }
  return { retryable: true, rateLimited: false, permanent: false, code: "SMTP_TRANSIENT_ERROR" };
}
