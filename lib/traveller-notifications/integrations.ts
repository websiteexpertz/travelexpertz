/**
 * Traveller Email Notification System — domain integration helpers.
 *
 * Thin, strongly-typed wrappers around `recordTravellerEventSafely` so existing
 * route handlers can emit the correct traveller notification with a single
 * call. Every helper is fire-safe: it never throws into the caller's business
 * flow and never blocks it on a notification failure.
 *
 * Only notifications with a genuine supporting trigger are emitted here. Events
 * whose underlying business feature does not yet exist remain registered but
 * blocked (see the registry `requiredDependencies` gate) and are intentionally
 * NOT wired here.
 *
 * The 10 preserved notifications are owned by the existing
 * lib/services/notifications engine and are deliberately not duplicated here.
 */
import { recordTravellerEventSafely } from "./notification-service";
import {
  cancelScheduledNotifications,
  reactivateSuppressedScheduledNotification,
} from "./persistence";
import { buildDeduplicationKey } from "./deduplication";
import { computeReviewReminderTime, computeUpcomingCheckoutTime } from "./scheduler";
import { formatIst } from "./escaping";
import type { RecordTravellerEventResult } from "./types";

function iso(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value as string);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

/** IST display string (empty string when the source value is absent). */
function ist(value: unknown, withTime = true): string {
  if (value instanceof Date || typeof value === "string" || typeof value === "number") {
    return formatIst(value, { withTime });
  }
  return "";
}

/** Public website base used for dashboard/policy links. */
const PORTAL_BASE_URL = process.env.TRAVELLER_PORTAL_URL?.trim() || "https://www.yatraexpertz.com";

// ---------------------------------------------------------------- Account

export interface TravellerAccountContext {
  travellerId: string;
  travellerEmail: string;
  name?: string;
}

export async function emitTravellerWelcome(
  account: TravellerAccountContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_WELCOME",
    eventId: account.travellerId,
    travellerEmail: account.travellerEmail,
    travellerId: account.travellerId,
    payload: {
      travellerEmail: account.travellerEmail,
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

export async function emitTravellerEmailVerification(input: {
  travellerEmail: string;
  verifyUrl?: string;
  expiresAt?: unknown;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_EMAIL_VERIFICATION",
    eventId: `${input.travellerEmail}:email-verification`,
    travellerEmail: input.travellerEmail,
    payload: {
      verifyUrl: input.verifyUrl,
      expiresAt: ist(input.expiresAt),
    },
  });
}

export interface TravellerLoginContext {
  ip?: string;
  deviceType?: string;
  browser?: string;
  operatingSystem?: string;
}

/**
 * Derives a login context (IP + device description) from request headers.
 * No signal is fabricated: unknown values are left undefined so the rendered
 * email simply omits the row.
 */
export function buildTravellerLoginContext(request: {
  headers: { get(name: string): string | null };
}): TravellerLoginContext {
  const firstHeader = (value: string | null) => (value || "").split(",")[0].trim();
  const ip =
    firstHeader(request.headers.get("x-forwarded-for")) ||
    request.headers.get("x-real-ip") ||
    undefined;
  const ua = (request.headers.get("user-agent") || "").toLowerCase();
  const deviceType = /mobile|android|iphone|ipad/.test(ua)
    ? "Mobile"
    : ua
      ? "Desktop"
      : undefined;
  const browser = !ua
    ? undefined
    : ua.includes("edg/")
      ? "Edge"
      : ua.includes("chrome")
        ? "Chrome"
        : ua.includes("safari")
          ? "Safari"
          : ua.includes("firefox")
            ? "Firefox"
            : "Unknown";
  const operatingSystem = !ua
    ? undefined
    : ua.includes("windows")
      ? "Windows"
      : ua.includes("mac os")
        ? "macOS"
        : ua.includes("android")
          ? "Android"
          : ua.includes("iphone") || ua.includes("ipad")
            ? "iOS"
            : ua.includes("linux")
              ? "Linux"
              : "Unknown";
  return { ip, deviceType, browser, operatingSystem };
}

export async function emitTravellerLoginSuccess(input: {
  travellerId: string;
  travellerEmail: string;
  context: TravellerLoginContext;
  loginAt?: Date;
}): Promise<RecordTravellerEventResult> {
  const at = input.loginAt || new Date();
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_LOGIN_SUCCESS",
    eventId: `${input.travellerId}:login:${at.getTime()}`,
    travellerEmail: input.travellerEmail,
    travellerId: input.travellerId,
    payload: {
      loginAt: at.toISOString(),
      loginDate: ist(at, false),
      loginTimeIst: ist(at, true),
      deviceType: input.context.deviceType,
      browser: input.context.browser,
      os: input.context.operatingSystem,
      location: input.context.ip,
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

export async function emitTravellerPasswordReset(input: {
  travellerEmail: string;
  resetUrl?: string;
  expiresAt?: unknown;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PASSWORD_RESET",
    eventId: `${input.travellerEmail}:password-reset:${Date.now()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      resetUrl: input.resetUrl,
      expiresAt: ist(input.expiresAt),
    },
  });
}

export async function emitTravellerPasswordChanged(input: {
  travellerEmail: string;
  changedAt?: Date;
}): Promise<RecordTravellerEventResult> {
  const at = input.changedAt || new Date();
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PASSWORD_CHANGED",
    eventId: `${input.travellerEmail}:password-changed:${at.getTime()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      changedAt: at.toISOString(),
      changedTimeIst: ist(at, true),
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

export async function emitTravellerProfileUpdated(input: {
  travellerEmail: string;
  changedFields: string[];
  changedAt?: Date;
}): Promise<RecordTravellerEventResult> {
  const at = input.changedAt || new Date();
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PROFILE_UPDATED",
    eventId: `${input.travellerEmail}:profile-updated:${at.getTime()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      changeSummary: `Updated: ${input.changedFields.join(", ")}`,
      changedAt: at.toISOString(),
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

// ---------------------------------------------------------------- Booking

export interface TravellerBookingContext {
  travellerEmail: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  destination?: string;
  checkin?: unknown;
  checkout?: unknown;
  roomCategory?: string;
  guestsCount?: number | string;
  bookingStatus?: string;
  paymentStatus?: string;
  totalAmount?: number;
  advanceAmount?: number;
  totalPaid?: number;
  outstandingAmount?: number;
  paymentMethod?: string;
  paymentReference?: string;
  portalUrl?: string;
}

function bookingPayload(booking: TravellerBookingContext): Record<string, unknown> {
  return {
    bookingId: booking.bookingId,
    propertyName: booking.propertyName,
    bookingReference: booking.bookingReference,
    destination: booking.destination,
    checkinDate: ist(booking.checkin),
    checkoutDate: ist(booking.checkout),
    roomCategory: booking.roomCategory,
    guestsCount: booking.guestsCount,
    bookingStatus: booking.bookingStatus,
    paymentStatus: booking.paymentStatus,
    portalUrl: booking.portalUrl,
  };
}

function bookingPaymentPayload(booking: TravellerBookingContext): Record<string, unknown> {
  return {
    ...bookingPayload(booking),
    totalAmount: booking.totalAmount,
    advanceAmount: booking.advanceAmount,
    totalPaid: booking.totalPaid,
    outstandingAmount: booking.outstandingAmount,
    paymentMethod: booking.paymentMethod,
    paymentReference: booking.paymentReference,
    transactionDate: new Date().toISOString(),
  };
}

export async function emitTravellerBookingPending(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_BOOKING_PENDING",
    eventId: `${booking.bookingId}:pending`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: { ...bookingPayload(booking), bookingStatus: booking.bookingStatus || "Pending Confirmation" },
  });
}

// ---------------------------------------------------------------- Payment

export async function emitTravellerAdvancePaymentReceived(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_ADVANCE_PAYMENT_RECEIVED",
    eventId: `${booking.bookingId}:advance-payment:${booking.paymentReference || Date.now()}`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    paymentId: booking.paymentReference ?? null,
    payload: { ...bookingPaymentPayload(booking), paymentStatus: booking.paymentStatus || "Partially Paid" },
  });
}

export async function emitTravellerRemainingPaymentReceived(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_REMAINING_PAYMENT_RECEIVED",
    eventId: `${booking.bookingId}:remaining-payment:${booking.paymentReference || Date.now()}`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    paymentId: booking.paymentReference ?? null,
    payload: { ...bookingPaymentPayload(booking), paymentStatus: booking.paymentStatus || "Paid" },
  });
}

export async function emitTravellerFullPaymentReceived(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_FULL_PAYMENT_RECEIVED",
    eventId: `${booking.bookingId}:full-payment:${booking.paymentReference || Date.now()}`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    paymentId: booking.paymentReference ?? null,
    payload: {
      ...bookingPaymentPayload(booking),
      outstandingAmount: 0,
      paymentStatus: booking.paymentStatus || "Paid",
    },
  });
}

export async function emitTravellerPaymentPending(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PAYMENT_PENDING",
    eventId: `${booking.bookingId}:payment-pending:${booking.paymentReference || Date.now()}`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    paymentId: booking.paymentReference ?? null,
    payload: { ...bookingPaymentPayload(booking), paymentStatus: booking.paymentStatus || "Awaiting Verification" },
  });
}

export async function emitTravellerPaymentFailed(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PAYMENT_FAILED",
    eventId: `${booking.bookingId}:payment-failed:${booking.paymentReference || Date.now()}`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    paymentId: booking.paymentReference ?? null,
    payload: { ...bookingPaymentPayload(booking), paymentStatus: booking.paymentStatus || "Failed" },
  });
}

// ---------------------------------------------------------------- Cancellation

/**
 * Scenario A — a genuine cancellation request that has been persisted and is
 * awaiting approval. This must NEVER describe the booking as already cancelled.
 *
 * No such pending-approval workflow exists yet, so this emitter is intentionally
 * not wired to any route; the registry keeps TRAVELLER_CANCELLATION_REQUESTED
 * registered but disabled until that workflow is introduced.
 */
export async function emitTravellerCancellationRequested(
  booking: TravellerBookingContext,
  options: { cancellationPolicy?: string } = {}
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_CANCELLATION_REQUESTED",
    eventId: `${booking.bookingId}:cancellation-requested`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: {
      ...bookingPayload(booking),
      requestedAt: new Date().toISOString(),
      cancellationPolicy: options.cancellationPolicy,
    },
  });
}

export interface TravellerCancellationDetails {
  cancellationDate?: unknown;
  /** Applicable cancellation charges (never a refund). */
  cancellationCharges?: number;
  /** Refund amount — supplied ONLY when a refund has genuinely been verified. */
  refundAmount?: number;
  refundStatus?: string;
}

/**
 * Scenario B — a successfully cancelled booking. Describes the confirmed
 * cancellation together with the applicable charges; refund figures are only
 * ever included when a refund has been independently verified.
 */
export async function emitTravellerBookingCancelled(
  booking: TravellerBookingContext,
  details: TravellerCancellationDetails = {}
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_BOOKING_CANCELLED",
    eventId: `${booking.bookingId}:cancelled`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: {
      ...bookingPayload(booking),
      bookingStatus: "Cancelled",
      cancellationDate: ist(details.cancellationDate, false),
      cancellationCharges: details.cancellationCharges,
      refundAmount: details.refundAmount,
      refundStatus: details.refundStatus,
    },
  });
}

// ------------------------------------------------- Composite doc helpers
// These derive the traveller context from an authoritative, already-persisted
// booking record so an existing route can emit the correct traveller event with
// a single call. The recipient is always the booking's own guest email — never
// a caller-supplied address. All helpers are fire-safe.

function num(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

/**
 * Builds a traveller booking context from a persisted booking document.
 * Returns null when the minimum identity fields (guest email + booking id) are
 * absent, so the caller simply skips emission.
 */
export function travellerBookingContextFromDoc(
  booking: Record<string, unknown>
): TravellerBookingContext | null {
  const travellerEmail = String(
    booking.guestEmail ||
      (booking.guestDetails as Record<string, unknown> | undefined)?.email ||
      ""
  )
    .toLowerCase()
    .trim();
  const bookingId = String(booking._id || booking.bookingId || booking.id || "");
  if (!travellerEmail || !bookingId) return null;

  const propertyId =
    booking.hotelId || booking.homestayId || booking.propertyId || null;
  const total = num(booking.totalPrice ?? booking.totalAmount ?? booking.total_amount);
  const amountToPay = num(booking.amountToPay);
  const balanceDue = num(booking.balanceDueAtHotel);
  const paymentReference =
    booking.paymentId ||
    booking.cashfreePaymentId ||
    booking.gatewayPaymentId ||
    booking.cashfreeOrderId ||
    booking.orderId;

  return {
    travellerEmail,
    bookingId,
    propertyId: propertyId ? String(propertyId) : null,
    propertyName: (booking.propertyName ||
      booking.hotelName ||
      booking.homestayName) as string | undefined,
    bookingReference: (booking.bookingReference as string) || bookingId,
    destination: (booking.destination || booking.city) as string | undefined,
    checkin: booking.checkin || booking.checkIn,
    checkout: booking.checkout || booking.checkOut,
    roomCategory: (booking.roomType || booking.roomCategory) as string | undefined,
    guestsCount: num(booking.guests ?? booking.guestCount ?? booking.guestsCount),
    bookingStatus: booking.bookingStatus as string | undefined,
    paymentStatus: booking.paymentStatus as string | undefined,
    totalAmount: total,
    advanceAmount: booking.paymentOption === "commission" ? amountToPay : undefined,
    totalPaid: amountToPay,
    outstandingAmount:
      balanceDue ??
      (total !== undefined && amountToPay !== undefined
        ? Math.max(0, total - amountToPay)
        : undefined),
    paymentMethod: (booking.paymentMethod as string) || undefined,
    paymentReference: paymentReference ? String(paymentReference) : undefined,
  };
}

/** Emits TRAVELLER_BOOKING_PENDING for a freshly created pending booking doc. */
export async function emitTravellerBookingPendingFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  await emitTravellerBookingPending(ctx);
}

/**
 * Emits the correct payment-received traveller event for a committed payment.
 * A "commission" booking collects only the platform advance up front, so it
 * produces an advance-payment notification; a "full" booking produces the
 * full-payment notification.
 */
export async function emitTravellerPaymentReceivedFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  const total = ctx.totalAmount;
  const paid = ctx.totalPaid;
  const fullyPaid =
    booking.paymentOption !== "commission" &&
    total !== undefined &&
    paid !== undefined &&
    paid >= total - 0.01;
  if (fullyPaid) {
    await emitTravellerFullPaymentReceived(ctx);
  } else {
    await emitTravellerAdvancePaymentReceived(ctx);
  }
}

/** Emits TRAVELLER_PAYMENT_FAILED for a gateway failure state. */
export async function emitTravellerPaymentFailedFromDoc(
  booking: Record<string, unknown>,
  failureStatus?: string
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  await emitTravellerPaymentFailed({
    ...ctx,
    paymentStatus: failureStatus || ctx.paymentStatus || "Failed",
  });
}

/**
 * Scenario B — emits TRAVELLER_BOOKING_CANCELLED for a booking doc whose
 * cancellation has genuinely committed (bookingStatus === "cancelled").
 *
 * The cancellation date and applicable charges are taken from the persisted
 * `cancellation` record. Refund figures are surfaced ONLY when a refund has
 * been independently verified: the advisory cancellation record merely requests
 * manual review (`refund.reviewRequired`), which is never treated as a refund.
 */
export async function emitTravellerBookingCancelledFromDoc(
  booking: Record<string, unknown>,
  _reason?: string
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;

  const cancellation =
    (booking.cancellation as Record<string, unknown> | undefined) || {};
  const refund =
    (cancellation.refund as Record<string, unknown> | undefined) || {};
  const refundVerified =
    refund.verified === true ||
    refund.status === "COMPLETED" ||
    refund.status === "PROCESSED";

  await emitTravellerBookingCancelled(
    { ...ctx, bookingStatus: "Cancelled" },
    {
      cancellationDate: cancellation.cancelledAt ?? booking.updatedAt,
      cancellationCharges: num(cancellation.chargeAmount),
      refundAmount: refundVerified
        ? num(refund.refundedAmount ?? refund.amount)
        : undefined,
      refundStatus: refundVerified ? String(refund.status ?? "Processed") : undefined,
    }
  );
}

/** Emits TRAVELLER_CHECKIN_SUCCESS for a checked-in booking doc. */
export async function emitTravellerCheckinSuccessFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  await emitTravellerCheckinSuccess(ctx, {
    checkinTime: booking.actualCheckInAt || booking.checkinTime,
  });
}

/** Emits TRAVELLER_STAY_COMPLETED for a checked-out booking doc. */
export async function emitTravellerStayCompletedFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  await emitTravellerStayCompleted(ctx);
}

/**
 * §4 — the Checkout Thank You email, used as the single physical delivery for a
 * completed checkout. It carries the traveller name, booking reference,
 * property, stay dates, genuine stay-completion status (only when completed), a
 * thank-you message, invoice availability and the booking-history link. It
 * never attaches a document, so no duplicate invoice or review invitation is
 * produced.
 */
export async function emitTravellerCheckoutThankYou(
  booking: TravellerBookingContext,
  options: { stayCompleted?: boolean } = {}
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_CHECKOUT_THANK_YOU",
    eventId: `${booking.bookingId}:checkout-thank-you`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: {
      ...bookingPayload(booking),
      bookingStatus: "Completed",
      stayCompletionStatus: options.stayCompleted ? "Completed" : undefined,
      invoiceAvailability: "Available in your account",
      bookingHistoryUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

/**
 * §4 — Consolidates checkout and stay completion into ONE physical email.
 *
 * - When both events genuinely occurred together, a single Checkout Thank You
 *   email is delivered and TRAVELLER_STAY_COMPLETED is recorded as COVERED by
 *   that communication (no second physical delivery).
 * - When only one event occurred, that event's own behaviour is applied.
 */
export async function emitTravellerCheckoutConsolidatedFromDoc(
  booking: Record<string, unknown>,
  events: { checkout: boolean; stayCompleted: boolean }
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;

  if (events.checkout) {
    await emitTravellerCheckoutThankYou(ctx, {
      stayCompleted: events.stayCompleted,
    });
  }

  if (events.stayCompleted) {
    if (events.checkout) {
      // Covered by the consolidated Checkout Thank You email above — recorded so
      // both events are accounted for, without a second physical delivery.
      await recordTravellerEventSafely({
        eventType: "TRAVELLER_STAY_COMPLETED",
        eventId: `${ctx.bookingId}:stay-completed`,
        travellerEmail: ctx.travellerEmail,
        bookingId: ctx.bookingId,
        propertyId: ctx.propertyId ?? null,
        payload: bookingPayload(ctx),
        recordOnly: true,
        recordOnlyReason: "COVERED_BY_CONSOLIDATED_CHECKOUT_THANK_YOU",
      });
    } else {
      await emitTravellerStayCompleted(ctx);
    }
  }
}

// ---------------------------------------------------------------- Stay lifecycle

export async function emitTravellerCheckinSuccess(
  booking: TravellerBookingContext,
  options: { checkinTime?: unknown } = {}
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_CHECKIN_SUCCESS",
    eventId: `${booking.bookingId}:checkin-success`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: { ...bookingPayload(booking), checkinTime: ist(options.checkinTime) },
  });
}

export async function emitTravellerStayCompleted(
  booking: TravellerBookingContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_STAY_COMPLETED",
    eventId: `${booking.bookingId}:stay-completed`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    payload: bookingPayload(booking),
  });
}

/**
 * Persists an upcoming-checkout reminder (scheduled). Idempotent via a
 * deterministic discriminator keyed on the checkout timestamp.
 */
export async function scheduleTravellerUpcomingCheckout(
  booking: TravellerBookingContext,
  scheduledAt: Date
): Promise<RecordTravellerEventResult> {
  if (!scheduledAt || scheduledAt.getTime() <= Date.now()) {
    return { recorded: false, deliveryQueued: false, reason: "SCHEDULE_IN_PAST" };
  }
  const discriminator = String(scheduledAt.getTime());
  const result = await recordTravellerEventSafely({
    eventType: "TRAVELLER_UPCOMING_CHECKOUT",
    eventId: `${booking.bookingId}:upcoming-checkout`,
    travellerEmail: booking.travellerEmail,
    bookingId: booking.bookingId,
    propertyId: booking.propertyId ?? null,
    deduplicationDiscriminator: discriminator,
    scheduledAt,
    payload: {
      ...bookingPayload(booking),
      checkoutTime: ist(booking.checkout),
      outstandingAmountFormatted: undefined,
    },
  });

  // §6 — a booking rescheduled away from and then back to its original dates
  // produces an identical deduplication key. The earlier reminder was already
  // suppressed, so the insert is rejected as a "duplicate" and the valid
  // reminder would be lost. Reactivate that suppressed reminder instead.
  if (!result.recorded && result.reason === "DUPLICATE_SUPPRESSED") {
    const deduplicationKey = buildDeduplicationKey({
      eventType: "TRAVELLER_UPCOMING_CHECKOUT",
      eventId: `${booking.bookingId}:upcoming-checkout`,
      discriminator,
    });
    const reactivated = await reactivateSuppressedScheduledNotification({
      deduplicationKey,
      scheduledAt,
    });
    if (reactivated) {
      return {
        recorded: true,
        deliveryQueued: true,
        notificationId: reactivated,
        reason: "REACTIVATED",
      };
    }
  }

  return result;
}

/** Cancels all pending scheduled traveller notifications for a booking. */
export async function cancelTravellerBookingReminders(
  bookingId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications({ bookingId }, reason);
}

/**
 * Cancels any pending upcoming-checkout reminder for a booking (e.g. after
 * checkout or no-show) so an obsolete reminder can never be delivered.
 */
export async function cancelTravellerUpcomingCheckoutReminder(
  bookingId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications(
    { bookingId, eventType: "TRAVELLER_UPCOMING_CHECKOUT" },
    reason
  );
}

/**
 * Cancels any pending review reminder for a booking (e.g. once a review has
 * been submitted) so the traveller is never reminded after reviewing.
 */
export async function cancelTravellerReviewReminder(
  bookingId: string,
  reason: string
): Promise<number> {
  return cancelScheduledNotifications(
    { bookingId, eventType: "TRAVELLER_REVIEW_REMINDER" },
    reason
  );
}

/**
 * Schedules (or reschedules) the traveller upcoming-checkout reminder from a
 * persisted booking document, 2 hours before the actual configured checkout.
 * Any previously scheduled reminder for the same booking is cancelled first so
 * a changed checkout date/time never yields a duplicate or obsolete reminder.
 * The checkout time is never invented: a missing/invalid checkout is skipped.
 */
export async function scheduleTravellerUpcomingCheckoutFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const ctx = travellerBookingContextFromDoc(booking);
  if (!ctx) return;
  const scheduledAt = computeUpcomingCheckoutTime(ctx.checkout);
  if (!scheduledAt) return;
  await cancelTravellerUpcomingCheckoutReminder(
    ctx.bookingId,
    "Rescheduled: checkout date/time changed"
  );
  await scheduleTravellerUpcomingCheckout(ctx, scheduledAt);
}

// ---------------------------------------------------------------- Reviews

export interface TravellerReviewContext {
  travellerEmail: string;
  reviewId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  bookingId?: string | null;
  rating?: number | string;
  reviewUrl?: string;
}

export async function emitTravellerReviewSubmitted(
  review: TravellerReviewContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_REVIEW_SUBMITTED",
    eventId: review.reviewId,
    travellerEmail: review.travellerEmail,
    reviewId: review.reviewId,
    bookingId: review.bookingId ?? null,
    propertyId: review.propertyId ?? null,
    payload: {
      propertyName: review.propertyName,
      bookingReference: review.bookingReference,
      rating: review.rating,
    },
  });
}

export async function emitTravellerReviewPublished(
  review: TravellerReviewContext,
  publishedAt?: Date
): Promise<RecordTravellerEventResult> {
  const at = publishedAt || new Date();
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_REVIEW_PUBLISHED",
    eventId: `${review.reviewId}:published`,
    travellerEmail: review.travellerEmail,
    reviewId: review.reviewId,
    propertyId: review.propertyId ?? null,
    payload: {
      propertyName: review.propertyName,
      rating: review.rating,
      publishedAt: at.toISOString(),
      reviewUrl: review.reviewUrl,
    },
  });
}

export async function emitTravellerReviewRejected(
  review: TravellerReviewContext,
  reason?: string
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_REVIEW_REJECTED",
    eventId: `${review.reviewId}:rejected`,
    travellerEmail: review.travellerEmail,
    reviewId: review.reviewId,
    propertyId: review.propertyId ?? null,
    payload: {
      propertyName: review.propertyName,
      reason,
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

/**
 * Persists a review reminder (scheduled) for a completed stay. Idempotent via a
 * deterministic discriminator.
 */
export async function scheduleTravellerReviewReminder(input: {
  travellerEmail: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  reviewUrl?: string;
  scheduledAt: Date;
}): Promise<RecordTravellerEventResult> {
  if (!input.scheduledAt || input.scheduledAt.getTime() <= Date.now()) {
    return { recorded: false, deliveryQueued: false, reason: "SCHEDULE_IN_PAST" };
  }
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_REVIEW_REMINDER",
    eventId: `${input.bookingId}:review-reminder`,
    travellerEmail: input.travellerEmail,
    bookingId: input.bookingId,
    propertyId: input.propertyId ?? null,
    deduplicationDiscriminator: String(input.scheduledAt.getTime()),
    scheduledAt: input.scheduledAt,
    payload: {
      propertyName: input.propertyName,
      bookingReference: input.bookingReference,
      reviewUrl: input.reviewUrl,
    },
  });
}

/**
 * Schedules the traveller review reminder 72 hours after the actual recorded
 * review-invitation timestamp (never merely the stay-completion time). The
 * invitation itself is owned by the existing REVIEW_REQUEST workflow and is not
 * duplicated here.
 */
export async function scheduleTravellerReviewReminderFromInvitation(input: {
  booking: Record<string, unknown>;
  invitationAt: Date;
}): Promise<void> {
  const ctx = travellerBookingContextFromDoc(input.booking);
  if (!ctx) return;
  const scheduledAt = computeReviewReminderTime(input.invitationAt);
  if (!scheduledAt) return;
  await scheduleTravellerReviewReminder({
    travellerEmail: ctx.travellerEmail,
    bookingId: ctx.bookingId,
    propertyId: ctx.propertyId ?? null,
    propertyName: ctx.propertyName,
    bookingReference: ctx.bookingReference,
    reviewUrl: `${PORTAL_BASE_URL}/review?bookingId=${ctx.bookingId}`,
    scheduledAt,
  });
}

// ---------------------------------------------------------------- Enquiries

export async function emitTravellerContactAcknowledgement(input: {
  travellerEmail: string;
  enquiryReference?: string;
  subject?: string;
  enquiryId?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_CONTACT_ACKNOWLEDGEMENT",
    eventId: `${input.enquiryId || input.travellerEmail}:contact-ack`,
    travellerEmail: input.travellerEmail,
    enquiryId: input.enquiryId ?? null,
    payload: {
      enquiryReference: input.enquiryReference,
      subject: input.subject,
    },
  });
}

export async function emitTravellerPropertyEnquiryReceived(input: {
  travellerEmail: string;
  enquiryId: string;
  enquiryReference?: string;
  propertyName?: string;
  destination?: string;
  checkin?: unknown;
  checkout?: unknown;
  guestsCount?: number | string;
  roomsCount?: number | string;
  requirements?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PROPERTY_ENQUIRY_RECEIVED",
    eventId: input.enquiryId,
    travellerEmail: input.travellerEmail,
    enquiryId: input.enquiryId,
    payload: {
      enquiryReference: input.enquiryReference,
      propertyName: input.propertyName,
      destination: input.destination,
      checkinDate: ist(input.checkin, false),
      checkoutDate: ist(input.checkout, false),
      guestsCount: input.guestsCount,
      roomsCount: input.roomsCount,
      requirements: input.requirements,
    },
  });
}

export async function emitTravellerPackageEnquiryReceived(input: {
  travellerEmail: string;
  enquiryId: string;
  enquiryReference?: string;
  packageName?: string;
  destination?: string;
  proposedDates?: string;
  travellerCount?: number | string;
  duration?: string;
  requirements?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_PACKAGE_ENQUIRY_RECEIVED",
    eventId: input.enquiryId,
    travellerEmail: input.travellerEmail,
    enquiryId: input.enquiryId,
    payload: {
      enquiryReference: input.enquiryReference,
      packageName: input.packageName,
      destination: input.destination,
      proposedDates: input.proposedDates,
      travellerCount: input.travellerCount,
      duration: input.duration,
      requirements: input.requirements,
    },
  });
}

export async function emitTravellerFlightEnquiryReceived(input: {
  travellerEmail: string;
  enquiryId: string;
  enquiryReference?: string;
  tripType?: string;
  from?: string;
  to?: string;
  departureDate?: string;
  returnDate?: string | null;
  travelClass?: string;
  passengers?: number | string;
  preferredAirline?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_FLIGHT_ENQUIRY_RECEIVED",
    eventId: input.enquiryId,
    travellerEmail: input.travellerEmail,
    enquiryId: input.enquiryId,
    payload: {
      enquiryReference: input.enquiryReference,
      tripType: input.tripType,
      from: input.from,
      to: input.to,
      departureDate: input.departureDate,
      returnDate: input.returnDate ?? undefined,
      travelClass: input.travelClass,
      passengers: input.passengers,
      preferredAirline: input.preferredAirline,
    },
  });
}

export async function emitTravellerBusEnquiryReceived(input: {
  travellerEmail: string;
  enquiryId: string;
  enquiryReference?: string;
  origin?: string;
  destination?: string;
  travelDate?: string;
  passengers?: number | string;
  busPreference?: string;
  requirements?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_BUS_ENQUIRY_RECEIVED",
    eventId: input.enquiryId,
    travellerEmail: input.travellerEmail,
    enquiryId: input.enquiryId,
    payload: {
      enquiryReference: input.enquiryReference,
      origin: input.origin,
      destination: input.destination,
      travelDate: input.travelDate,
      passengers: input.passengers,
      busPreference: input.busPreference,
      requirements: input.requirements,
    },
  });
}

// ---------------------------------------------------------------- Support

export interface TravellerSupportContext {
  travellerEmail: string;
  supportTicketId: string;
  ticketNumber?: string;
  subject?: string;
  category?: string;
  priority?: string;
  bookingReference?: string;
  ticketUrl?: string;
}

export async function emitTravellerSupportTicketCreated(
  ticket: TravellerSupportContext
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_SUPPORT_TICKET_CREATED",
    eventId: ticket.supportTicketId,
    travellerEmail: ticket.travellerEmail,
    supportTicketId: ticket.supportTicketId,
    payload: {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      category: ticket.category,
      priority: ticket.priority,
      bookingReference: ticket.bookingReference,
      dashboardUrl: `${PORTAL_BASE_URL}/traveller`,
    },
  });
}

export async function emitTravellerSupportTicketResponse(
  ticket: TravellerSupportContext,
  responseSummary: string
): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_SUPPORT_TICKET_RESPONSE",
    eventId: `${ticket.supportTicketId}:response:${Date.now()}`,
    travellerEmail: ticket.travellerEmail,
    supportTicketId: ticket.supportTicketId,
    payload: {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      responseSummary,
      ticketUrl: ticket.ticketUrl,
    },
  });
}

export async function emitTravellerSupportTicketResolved(
  ticket: TravellerSupportContext,
  resolvedAt?: Date
): Promise<RecordTravellerEventResult> {
  const at = resolvedAt || new Date();
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_SUPPORT_TICKET_RESOLVED",
    eventId: `${ticket.supportTicketId}:resolved`,
    travellerEmail: ticket.travellerEmail,
    supportTicketId: ticket.supportTicketId,
    payload: {
      ticketNumber: ticket.ticketNumber,
      subject: ticket.subject,
      resolvedAt: at.toISOString(),
      ticketUrl: ticket.ticketUrl,
    },
  });
}

// ---------------------------------------------------------------- Administration

export async function emitTravellerTermsPolicyUpdated(input: {
  travellerEmail: string;
  documentName?: string;
  effectiveDate?: string;
  policyUrl?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_TERMS_POLICY_UPDATED",
    eventId: `${input.travellerEmail}:terms-updated:${input.effectiveDate || Date.now()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      documentName: input.documentName,
      effectiveDate: input.effectiveDate,
      policyUrl: input.policyUrl,
    },
  });
}

export async function emitTravellerMaintenanceAnnouncement(input: {
  travellerEmail: string;
  maintenanceWindow?: string;
  impact?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_MAINTENANCE_ANNOUNCEMENT",
    eventId: `${input.travellerEmail}:maintenance:${input.maintenanceWindow || Date.now()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      maintenanceWindow: input.maintenanceWindow,
      impact: input.impact,
    },
  });
}

export async function emitTravellerImportantAnnouncement(input: {
  travellerEmail: string;
  title?: string;
  message?: string;
  effectiveDate?: string;
}): Promise<RecordTravellerEventResult> {
  return recordTravellerEventSafely({
    eventType: "TRAVELLER_IMPORTANT_ANNOUNCEMENT",
    eventId: `${input.travellerEmail}:announcement:${input.title || Date.now()}`,
    travellerEmail: input.travellerEmail,
    payload: {
      title: input.title,
      message: input.message,
      effectiveDate: input.effectiveDate,
    },
  });
}
