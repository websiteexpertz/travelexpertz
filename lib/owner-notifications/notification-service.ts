/**
 * Owner Email Notification System — centralized event dispatch.
 *
 * `recordOwnerEvent` is the single entry point every domain integration calls.
 * It persists the notification intent (durable outbox) and returns immediately;
 * it never performs SMTP delivery inline. Actual delivery happens in the worker.
 *
 * Delivery is withheld (notification persisted as SUPPRESSED) unless real
 * delivery has been explicitly enabled, so no owner email is ever sent before
 * the dedicated mailbox and test recipient have been approved.
 */
import { ObjectId } from "mongodb";
import { buildDeduplicationKey } from "./deduplication";
import { createDeliveryRecord, insertNotificationWithDeduplication } from "./persistence";
import { getOwnerNotificationDefinition } from "./registry";
import { getMaxAttempts } from "./retry-policy";
import { checkNotificationAllowed } from "./preferences";
import { validateOwnerNotificationPayload } from "./payload-validation";
import {
  getOwnerNotificationSender,
  resolveEffectiveRecipient,
  isOwnerNotificationDeliveryEnabled,
  isOwnerNotificationTestMode,
} from "./transport";
import { resolveOwnerById, verifyOwnerResourceRelationship } from "./recipient-resolver";
import type { OwnerNotificationStatus, RecordOwnerEventInput, RecordOwnerEventResult } from "./types";
import { OWNER_NOTIFICATION_TEMPLATE_VERSION } from "./persistence";

/** Reasons a notification may be recorded or withheld. */
export const SUPPRESSION_REASONS = {
  DELIVERY_DISABLED: "DELIVERY_DISABLED_PENDING_APPROVAL",
  TEST_RECIPIENT_MISSING: "TEST_RECIPIENT_MISSING",
  RECORD_ONLY: "RECORD_ONLY",
} as const;

async function createDeliveryIfEnabled(input: {
  notificationId: string;
  eventType: string;
  recipient: string | null;
  status: OwnerNotificationStatus;
  nextAttemptAt: Date | null;
  isTest: boolean;
}): Promise<boolean> {
  if (!input.recipient) return false;
  await createDeliveryRecord({
    notificationId: input.notificationId,
    eventType: input.eventType,
    sender: getOwnerNotificationSender(),
    recipient: input.recipient,
    status: input.status,
    maxAttempts: getMaxAttempts(),
    nextAttemptAt: input.nextAttemptAt,
    isTest: input.isTest,
  });
  return true;
}

/**
 * Records a notification event.
 *
 * @returns whether the intent was recorded and whether a delivery was queued.
 */
export async function recordOwnerEvent(
  input: RecordOwnerEventInput
): Promise<RecordOwnerEventResult> {
  const definition = getOwnerNotificationDefinition(input.eventType);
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
  const validation = validateOwnerNotificationPayload(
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

  // 2. Server-side owner resolution.
  const resolution = await resolveOwnerById(input.ownerId);
  if (!resolution.ok || !resolution.recipient) {
    return { recorded: false, deliveryQueued: false, reason: resolution.reason };
  }

  // 3. Relationship validation — never send across owner boundaries.
  const relationship = await verifyOwnerResourceRelationship(input.ownerId, {
    propertyId: input.propertyId,
    bookingId: input.bookingId,
    dealId: input.dealId,
    settlementId: input.settlementId,
    inquiryId: input.inquiryId,
    reviewId: input.reviewId,
  });
  if (!relationship.ok) {
    return { recorded: false, deliveryQueued: false, reason: relationship.reason };
  }

  // 4. Preference enforcement (mandatory always allowed).
  const preference = await checkNotificationAllowed(definition, input.ownerId);
  if (!preference.allowed) {
    return { recorded: false, deliveryQueued: false, reason: preference.reason };
  }

  // 5. Build the notification record.
  const now = new Date();
  const scheduledAt = input.scheduledAt || null;
  const isScheduled = Boolean(scheduledAt && scheduledAt.getTime() > now.getTime());

  const payload: Record<string, unknown> = {
    ...validation.payload,
    ownerName: resolution.recipient.name,
  };

  const deduplicationKey = buildDeduplicationKey({
    eventType: input.eventType,
    eventId: input.eventId,
    discriminator:
      input.deduplicationDiscriminator ||
      (scheduledAt ? String(scheduledAt.getTime()) : null),
  });

  const { renderOwnerNotificationEmail } = await import("./templates/renderer");

  // 6. Delivery gate — withheld unless explicitly enabled / test-mode ready.
  const deliveryEnabled = isOwnerNotificationDeliveryEnabled();
  const testMode = isOwnerNotificationTestMode();
  const effective = resolveEffectiveRecipient(resolution.recipient.email);

  let status: OwnerNotificationStatus;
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

  const rendered = renderOwnerNotificationEmail(input.eventType, payload, {
    subjectPrefix: effective?.subjectPrefix || "",
  });

  const { notification, created } = await insertNotificationWithDeduplication({
    eventType: input.eventType,
    eventId: input.eventId,
    category: definition.category,
    priority: definition.priority,
    preferenceClass: definition.preferenceClass,
    ownerId: resolution.recipient.ownerId,
    ownerEmail: resolution.recipient.email,
    propertyId: input.propertyId ?? null,
    bookingId: input.bookingId ?? null,
    paymentId: input.paymentId ?? null,
    dealId: input.dealId ?? null,
    settlementId: input.settlementId ?? null,
    reviewId: input.reviewId ?? null,
    inquiryId: input.inquiryId ?? null,
    subject: rendered.subject,
    templateId: rendered.templateId,
    templateVersion: OWNER_NOTIFICATION_TEMPLATE_VERSION,
    payload,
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
        .then((worker) => worker.runOwnerNotificationWorker(10))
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
export async function recordOwnerEventSafely(
  input: RecordOwnerEventInput
): Promise<RecordOwnerEventResult> {
  try {
    return await recordOwnerEvent(input);
  } catch (error) {
    console.error(
      `[owner-notifications] failed to record ${input.eventType}:`,
      error instanceof Error ? error.message : error
    );
    return { recorded: false, deliveryQueued: false, reason: "RECORD_FAILED" };
  }
}

export function toObjectIdOrNull(value: string | null | undefined): ObjectId | null {
  return value && ObjectId.isValid(value) ? new ObjectId(value) : null;
}
