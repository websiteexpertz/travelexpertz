/**
 * Traveller Email Notification System — centralized event dispatch.
 *
 * `recordTravellerEvent` is the single entry point every domain integration
 * calls. It persists the notification intent (durable outbox) and returns
 * immediately; it never performs SMTP delivery inline. Actual delivery happens
 * in the worker.
 *
 * Delivery is withheld (notification persisted as SUPPRESSED) unless real
 * delivery has been explicitly enabled, so no traveller email is ever sent
 * before delivery is approved and the test recipient is configured.
 */
import { buildDeduplicationKey } from "./deduplication";
import {
  createDeliveryRecord,
  insertNotificationWithDeduplication,
  TRAVELLER_NOTIFICATION_TEMPLATE_VERSION,
} from "./persistence";
import { getTravellerNotificationDefinition } from "./registry";
import { getMaxAttempts } from "./retry-policy";
import { checkNotificationAllowed } from "./preferences";
import { validateTravellerNotificationPayload } from "./payload-validation";
import {
  getTravellerNotificationSender,
  isTravellerNotificationDeliveryEnabled,
  isTravellerNotificationTestMode,
  resolveTravellerRecipient,
} from "./transport";
import { resolveTravellerByEmail } from "./recipient-resolver";
import { renderTravellerNotificationEmail } from "./templates/renderer";
import type {
  RecordTravellerEventInput,
  RecordTravellerEventResult,
  TravellerNotificationStatus,
} from "./types";

/** Reasons a notification may be recorded but withheld. */
export const SUPPRESSION_REASONS = {
  DELIVERY_DISABLED: "DELIVERY_DISABLED_PENDING_APPROVAL",
  TEST_RECIPIENT_MISSING: "TEST_RECIPIENT_MISSING",
  RECORD_ONLY: "RECORD_ONLY",
} as const;

async function createDeliveryIfEnabled(input: {
  notificationId: string;
  eventType: string;
  recipient: string | null;
  status: TravellerNotificationStatus;
  nextAttemptAt: Date | null;
  isTest: boolean;
}): Promise<boolean> {
  if (!input.recipient) return false;
  await createDeliveryRecord({
    notificationId: input.notificationId,
    eventType: input.eventType,
    sender: getTravellerNotificationSender(),
    recipient: input.recipient,
    status: input.status,
    maxAttempts: getMaxAttempts(),
    nextAttemptAt: input.nextAttemptAt,
    isTest: input.isTest,
  });
  return true;
}

/**
 * Records a traveller notification event.
 *
 * @returns whether the intent was recorded and whether a delivery was queued.
 */
export async function recordTravellerEvent(
  input: RecordTravellerEventInput
): Promise<RecordTravellerEventResult> {
  const definition = getTravellerNotificationDefinition(input.eventType);
  if (!definition) {
    return { recorded: false, deliveryQueued: false, reason: "NOT_REGISTERED" };
  }
  if (!definition.enabled) {
    return {
      recorded: false,
      deliveryQueued: false,
      reason: `TRIGGER_BLOCKED:${definition.requiredDependencies.join(",")}`,
    };
  }

  // 1. Payload validation (server-authored payloads only; never trust frontend).
  const validation = validateTravellerNotificationPayload(
    input.eventType,
    input.payload
  );
  if (!validation.valid) {
    return {
      recorded: false,
      deliveryQueued: false,
      reason: `PAYLOAD_INVALID:${validation.errors.join("; ")}`,
    };
  }

  // 2. Server-side traveller resolution (authoritative record, never user input).
  const resolution = await resolveTravellerByEmail(input.travellerEmail);
  if (!resolution.ok || !resolution.recipient) {
    return { recorded: false, deliveryQueued: false, reason: resolution.reason };
  }

  // 3. Preference enforcement (mandatory / essential always allowed).
  const preference = await checkNotificationAllowed(
    definition,
    resolution.recipient.travellerId
  );
  if (!preference.allowed) {
    return { recorded: false, deliveryQueued: false, reason: preference.reason };
  }

  // 4. Build the notification record.
  const now = new Date();
  const scheduledAt = input.scheduledAt || null;
  const isScheduled = Boolean(scheduledAt && scheduledAt.getTime() > now.getTime());

  const payload: Record<string, unknown> = {
    ...validation.payload,
    travellerName: resolution.recipient.name,
  };

  const deduplicationKey = buildDeduplicationKey({
    eventType: input.eventType,
    eventId: input.eventId,
    discriminator:
      input.deduplicationDiscriminator ||
      (scheduledAt ? String(scheduledAt.getTime()) : null),
  });

  // 5. Delivery gate — withheld unless explicitly enabled / test-mode ready.
  const deliveryEnabled = isTravellerNotificationDeliveryEnabled();
  const effective = resolveTravellerRecipient(resolution.recipient.email);

  let status: TravellerNotificationStatus;
  let suppressionReason: string | null = null;
  let deliveryRecipient: string | null = null;
  let isTest = false;

  if (input.recordOnly) {
    status = "SUPPRESSED";
    suppressionReason = input.recordOnlyReason || SUPPRESSION_REASONS.RECORD_ONLY;
  } else if (!deliveryEnabled) {
    status = "SUPPRESSED";
    suppressionReason = SUPPRESSION_REASONS.DELIVERY_DISABLED;
  } else if (!effective) {
    // Test mode without a configured test recipient: fail closed.
    status = "SUPPRESSED";
    suppressionReason = SUPPRESSION_REASONS.TEST_RECIPIENT_MISSING;
  } else {
    status = isScheduled ? "SCHEDULED" : "QUEUED";
    deliveryRecipient = effective.recipient;
    isTest = effective.isTest;
  }

  const rendered = renderTravellerNotificationEmail(input.eventType, payload, {
    subjectPrefix: effective?.subjectPrefix || "",
  });

  const { notification, created } = await insertNotificationWithDeduplication({
    eventType: input.eventType,
    eventId: input.eventId,
    category: definition.category,
    priority: definition.priority,
    preferenceClass: definition.preferenceClass,
    travellerId: resolution.recipient.travellerId,
    travellerEmail: resolution.recipient.email,
    bookingId: input.bookingId ?? null,
    paymentId: input.paymentId ?? null,
    propertyId: input.propertyId ?? null,
    reviewId: input.reviewId ?? null,
    enquiryId: input.enquiryId ?? null,
    supportTicketId: input.supportTicketId ?? null,
    subject: rendered.subject,
    templateId: rendered.templateId,
    templateVersion: TRAVELLER_NOTIFICATION_TEMPLATE_VERSION,
    validatedPayload: payload,
    deduplicationKey,
    status,
    statusReason: suppressionReason,
    scheduledAt,
    createdAt: now,
    updatedAt: now,
  });

  if (!created) {
    return {
      recorded: false,
      deliveryQueued: false,
      notificationId: notification._id?.toString(),
      reason: "DUPLICATE_SUPPRESSED",
    };
  }

  const notificationId = notification._id!.toString();

  if (deliveryRecipient && (status === "QUEUED" || status === "SCHEDULED")) {
    await createDeliveryIfEnabled({
      notificationId,
      eventType: input.eventType,
      recipient: deliveryRecipient,
      status,
      nextAttemptAt: isScheduled ? scheduledAt : now,
      isTest,
    });

    // Kick an immediate delivery sweep so queued mail goes out within
    // seconds instead of waiting for the next interval tick. Fire-and-forget:
    // the periodic sweep in instrumentation.ts remains the fallback.
    if (status === "QUEUED") {
      void import("./delivery-worker")
        .then((worker) => worker.runTravellerDeliveryCycle(10))
        .catch(() => undefined);
    }
  }

  return {
    recorded: true,
    deliveryQueued: Boolean(deliveryRecipient),
    notificationId,
    reason: suppressionReason || undefined,
  };
}

/**
 * Fire-safe wrapper for integration hooks. Never throws and never blocks the
 * caller's business operation on notification failure.
 */
export async function recordTravellerEventSafely(
  input: RecordTravellerEventInput
): Promise<RecordTravellerEventResult> {
  try {
    return await recordTravellerEvent(input);
  } catch (error) {
    console.error(
      `[traveller-notifications] failed to record ${input.eventType}:`,
      error instanceof Error ? error.message : error
    );
    return { recorded: false, deliveryQueued: false, reason: "RECORD_FAILED" };
  }
}

export { isTravellerNotificationTestMode };
