/**
 * Traveller Email Notification System — MongoDB persistence (transactional outbox).
 *
 * Introduces dedicated collections and never touches existing collections or the
 * owner notification collections:
 *   travellerNotifications             — notification intent / outbox records
 *   travellerNotificationDeliveries    — per-recipient delivery attempts & leases
 *   travellerNotificationMetrics       — duplicate-prevented counters
 */
import { randomUUID } from "crypto";
import { Collection, Db, ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import type {
  TravellerNotificationDeliveryRecord,
  TravellerNotificationRecord,
  TravellerNotificationStatus,
} from "./types";

export const TRAVELLER_NOTIFICATIONS_COLLECTION = "travellerNotifications";
export const TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION =
  "travellerNotificationDeliveries";
export const TRAVELLER_NOTIFICATION_METRICS_COLLECTION =
  "travellerNotificationMetrics";

export const TRAVELLER_NOTIFICATION_TEMPLATE_VERSION = "v1";

const METRICS_DOC_ID = "counters";

type NotificationDoc = TravellerNotificationRecord & { _id?: ObjectId };
type DeliveryDoc = TravellerNotificationDeliveryRecord & { _id?: ObjectId };

export async function travellerNotificationsCollection(
  db?: Db
): Promise<Collection<NotificationDoc>> {
  return (db || (await getDb())).collection<NotificationDoc>(
    TRAVELLER_NOTIFICATIONS_COLLECTION
  );
}

export async function travellerNotificationDeliveriesCollection(
  db?: Db
): Promise<Collection<DeliveryDoc>> {
  return (db || (await getDb())).collection<DeliveryDoc>(
    TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION
  );
}

export async function incrementDuplicatePrevented(count = 1): Promise<void> {
  const db = await getDb();
  await db.collection(TRAVELLER_NOTIFICATION_METRICS_COLLECTION).updateOne(
    { _id: METRICS_DOC_ID as unknown as ObjectId },
    { $inc: { duplicatesPrevented: count }, $set: { updatedAt: new Date() } },
    { upsert: true }
  );
}

export async function getDuplicatePreventedCount(): Promise<number> {
  const db = await getDb();
  const doc = await db
    .collection(TRAVELLER_NOTIFICATION_METRICS_COLLECTION)
    .findOne({ _id: METRICS_DOC_ID as unknown as ObjectId });
  return Number(doc?.duplicatesPrevented || 0);
}

let indexesEnsured = false;

/**
 * Creates the required indexes. Safe to call repeatedly.
 *
 * A unique index on `deduplicationKey` guarantees concurrent requests cannot
 * create the same notification twice, even under duplicate payment
 * verifications or retried API calls.
 */
export async function ensureTravellerNotificationIndexes(db?: Db): Promise<void> {
  if (indexesEnsured && !db) return;
  const database = db || (await getDb());
  const notifications = database.collection<NotificationDoc>(
    TRAVELLER_NOTIFICATIONS_COLLECTION
  );
  const deliveries = database.collection<DeliveryDoc>(
    TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION
  );

  await Promise.all([
    notifications.createIndex(
      { deduplicationKey: 1 },
      { unique: true, name: "idx_traveller_notifications_dedup_unique" }
    ),
    notifications.createIndex(
      { travellerId: 1, createdAt: -1 },
      { name: "idx_traveller_notifications_traveller_created" }
    ),
    notifications.createIndex(
      { travellerEmail: 1, createdAt: -1 },
      { name: "idx_traveller_notifications_email_created" }
    ),
    notifications.createIndex(
      { eventType: 1, createdAt: -1 },
      { name: "idx_traveller_notifications_event_created" }
    ),
    notifications.createIndex(
      { status: 1, scheduledAt: 1 },
      { name: "idx_traveller_notifications_status_scheduled" }
    ),
    deliveries.createIndex(
      { notificationId: 1 },
      { name: "idx_traveller_deliveries_notification" }
    ),
    deliveries.createIndex(
      { status: 1, nextAttemptAt: 1 },
      { name: "idx_traveller_deliveries_status_next_attempt" }
    ),
    deliveries.createIndex(
      { processingLeaseUntil: 1 },
      { name: "idx_traveller_deliveries_lease" }
    ),
    deliveries.createIndex(
      { eventType: 1, createdAt: -1 },
      { name: "idx_traveller_deliveries_event_created" }
    ),
  ]);

  if (!db) indexesEnsured = true;
}

export interface InsertTravellerNotificationResult {
  notification: NotificationDoc;
  created: boolean;
}

/**
 * Atomically inserts a notification. Relies on the unique deduplication index:
 * a duplicate key error means the notification already exists and is returned
 * unchanged (never re-sent).
 */
export async function insertNotificationWithDeduplication(
  record: Omit<TravellerNotificationRecord, "_id"> & { _id?: ObjectId }
): Promise<InsertTravellerNotificationResult> {
  await ensureTravellerNotificationIndexes();
  const collection = await travellerNotificationsCollection();
  const now = new Date();
  const doc: NotificationDoc = {
    ...record,
    createdAt: record.createdAt || now,
    updatedAt: now,
  };

  try {
    const result = await collection.insertOne(doc as NotificationDoc);
    return { notification: { ...doc, _id: result.insertedId }, created: true };
  } catch (error: unknown) {
    const code = (error as { code?: number })?.code;
    if (code === 11000) {
      const existing = await collection.findOne({
        deduplicationKey: record.deduplicationKey,
      });
      if (existing) {
        await incrementDuplicatePrevented().catch(() => {});
        return { notification: existing, created: false };
      }
    }
    throw error;
  }
}

export async function createDeliveryRecord(input: {
  notificationId: string;
  eventType: string;
  sender: string;
  recipient: string;
  status: TravellerNotificationStatus;
  maxAttempts: number;
  nextAttemptAt?: Date | null;
  isTest: boolean;
}): Promise<DeliveryDoc> {
  const collection = await travellerNotificationDeliveriesCollection();
  const now = new Date();
  const doc: DeliveryDoc = {
    notificationId: input.notificationId,
    eventType: input.eventType,
    sender: input.sender,
    recipient: input.recipient,
    status: input.status,
    attemptCount: 0,
    maxAttempts: input.maxAttempts,
    nextAttemptAt: input.nextAttemptAt ?? now,
    lastAttemptAt: null,
    processingLeaseUntil: null,
    claimToken: null,
    smtpMessageId: null,
    lastErrorCode: null,
    lastErrorMessage: null,
    acceptedAt: null,
    deliveredAt: null,
    isTest: input.isTest,
    createdAt: now,
    updatedAt: now,
  };
  const result = await collection.insertOne(doc);
  return { ...doc, _id: result.insertedId };
}

export async function markNotificationStatus(
  notificationId: string,
  status: TravellerNotificationStatus,
  reason?: string | null
): Promise<void> {
  const collection = await travellerNotificationsCollection();
  await collection.updateOne(
    { _id: new ObjectId(notificationId) },
    { $set: { status, statusReason: reason ?? null, updatedAt: new Date() } }
  );
}

/** Atomically claims the next eligible delivery using a processing lease. */
export async function claimNextEligibleDelivery(
  leaseMs: number
): Promise<{ delivery: DeliveryDoc; notification: NotificationDoc } | null> {
  const deliveries = await travellerNotificationDeliveriesCollection();
  const notifications = await travellerNotificationsCollection();
  const now = new Date();
  const claimToken = randomUUID();

  const claimed = await deliveries.findOneAndUpdate(
    {
      status: { $in: ["QUEUED", "RETRY_SCHEDULED"] },
      nextAttemptAt: { $lte: now },
      $or: [
        { processingLeaseUntil: null },
        { processingLeaseUntil: { $exists: false } },
        { processingLeaseUntil: { $lte: now } },
      ],
    },
    {
      $set: {
        status: "PROCESSING",
        claimToken,
        processingLeaseUntil: new Date(now.getTime() + leaseMs),
        lastAttemptAt: now,
        updatedAt: now,
      },
      $inc: { attemptCount: 1 },
    },
    { sort: { nextAttemptAt: 1, createdAt: 1 }, returnDocument: "after" }
  );

  if (!claimed) return null;

  const notification = await notifications.findOne({
    _id: new ObjectId(claimed.notificationId),
  });
  if (!notification) {
    await deliveries.updateOne(
      { _id: claimed._id },
      {
        $set: {
          status: "PERMANENTLY_FAILED",
          lastErrorCode: "NOTIFICATION_RECORD_MISSING",
          updatedAt: new Date(),
        },
      }
    );
    return null;
  }

  return { delivery: claimed, notification };
}

/** Recovers deliveries whose worker crashed mid-flight (expired leases). */
export async function recoverStaleDeliveries(): Promise<number> {
  const deliveries = await travellerNotificationDeliveriesCollection();
  const now = new Date();
  const result = await deliveries.updateMany(
    { status: "PROCESSING", processingLeaseUntil: { $lte: now } },
    {
      $set: {
        status: "RETRY_SCHEDULED",
        nextAttemptAt: now,
        claimToken: null,
        lastErrorCode: "LEASE_EXPIRED_RECOVERED",
        updatedAt: now,
      },
    }
  );
  return result.modifiedCount;
}

export async function updateDeliveryOutcome(
  deliveryId: ObjectId,
  claimToken: string,
  update: Partial<TravellerNotificationDeliveryRecord> & {
    status: TravellerNotificationStatus;
  }
): Promise<boolean> {
  const deliveries = await travellerNotificationDeliveriesCollection();
  const result = await deliveries.updateOne(
    { _id: deliveryId, claimToken },
    {
      $set: {
        ...update,
        claimToken: null,
        processingLeaseUntil: null,
        updatedAt: new Date(),
      },
    }
  );
  return result.modifiedCount === 1;
}

/** Promotes due scheduled notifications into the delivery queue. */
export async function findDueScheduledNotifications(
  limit: number
): Promise<NotificationDoc[]> {
  const notifications = await travellerNotificationsCollection();
  return notifications
    .find({ status: "SCHEDULED", scheduledAt: { $lte: new Date() } })
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .toArray();
}

export async function queueNotificationForDelivery(
  notificationId: ObjectId
): Promise<void> {
  const notifications = await travellerNotificationsCollection();
  const deliveries = await travellerNotificationDeliveriesCollection();
  await notifications.updateOne(
    { _id: notificationId, status: "SCHEDULED" },
    { $set: { status: "QUEUED", updatedAt: new Date() } }
  );
  await deliveries.updateOne(
    { notificationId: notificationId.toString(), status: "SCHEDULED" },
    { $set: { status: "QUEUED", nextAttemptAt: new Date(), updatedAt: new Date() } }
  );
}

/**
 * Reactivates a previously suppressed scheduled notification that shares the
 * same deduplication key (for example a booking rescheduled away and then back
 * to its original dates). Without this, the old SUPPRESSED row would
 * permanently block a now-valid reminder through the unique deduplication
 * index — the new intent would be dropped as a "duplicate".
 *
 * Returns the notification id when reactivated, or null when there is no
 * suppressed notification to reactivate (a genuine duplicate that was already
 * queued/sent stays untouched and is therefore never re-sent).
 */
export async function reactivateSuppressedScheduledNotification(input: {
  deduplicationKey: string;
  scheduledAt: Date;
}): Promise<string | null> {
  const notifications = await travellerNotificationsCollection();
  const deliveries = await travellerNotificationDeliveriesCollection();
  const existing = await notifications.findOneAndUpdate(
    { deduplicationKey: input.deduplicationKey, status: "SUPPRESSED" },
    {
      $set: {
        status: "SCHEDULED",
        statusReason: null,
        scheduledAt: input.scheduledAt,
        updatedAt: new Date(),
      },
    },
    { returnDocument: "after" }
  );
  if (!existing || !existing._id) return null;

  const notificationId = existing._id.toString();
  await deliveries.updateMany(
    { notificationId, status: "SUPPRESSED" },
    {
      $set: {
        status: "SCHEDULED",
        nextAttemptAt: input.scheduledAt,
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAt: new Date(),
      },
    }
  );
  return notificationId;
}

/**
 * Cancels pending scheduled notifications matching a filter, used when an
 * underlying booking is cancelled or rescheduled.
 */
export async function cancelScheduledNotifications(
  filter: Record<string, unknown>,
  reason: string
): Promise<number> {
  await ensureTravellerNotificationIndexes();
  const notifications = await travellerNotificationsCollection();
  const pending = await notifications
    .find({ ...filter, status: "SCHEDULED" })
    .project({ _id: 1 })
    .toArray();

  for (const doc of pending) {
    await suppressNotification(doc._id, reason);
  }
  return pending.length;
}

/** Cancels a scheduled notification that is no longer relevant. */
export async function suppressNotification(
  notificationId: ObjectId,
  reason: string
): Promise<void> {
  const notifications = await travellerNotificationsCollection();
  const deliveries = await travellerNotificationDeliveriesCollection();
  await notifications.updateOne(
    { _id: notificationId, status: { $in: ["SCHEDULED", "QUEUED", "RETRY_SCHEDULED"] } },
    { $set: { status: "SUPPRESSED", statusReason: reason, updatedAt: new Date() } }
  );
  await deliveries.updateMany(
    {
      notificationId: notificationId.toString(),
      status: { $in: ["SCHEDULED", "QUEUED", "RETRY_SCHEDULED"] },
    },
    {
      $set: {
        status: "SUPPRESSED",
        nextAttemptAt: null,
        lastErrorCode: reason,
        updatedAt: new Date(),
      },
    }
  );
}
