/**
 * Owner Email Notification System — MongoDB persistence (transactional outbox).
 *
 * Introduces four dedicated collections and never touches existing collections:
 *   ownerNotifications            — notification intent / outbox records
 *   ownerNotificationDeliveries   — per-recipient delivery attempts & leases
 *   ownerNotificationPreferences  — owner notification preferences
 *   ownerNotificationSchedules    — scheduled reminder bookkeeping
 */
import { randomUUID } from "crypto";
import { Collection, Db, ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import type {
  OwnerNotificationDeliveryRecord,
  OwnerNotificationRecord,
  OwnerNotificationStatus,
} from "./types";

export const OWNER_NOTIFICATIONS_COLLECTION = "ownerNotifications";
export const OWNER_NOTIFICATION_DELIVERIES_COLLECTION = "ownerNotificationDeliveries";
export const OWNER_NOTIFICATION_PREFERENCES_COLLECTION = "ownerNotificationPreferences";
export const OWNER_NOTIFICATION_SCHEDULES_COLLECTION = "ownerNotificationSchedules";
export const OWNER_NOTIFICATION_METRICS_COLLECTION = "ownerNotificationMetrics";
export const OWNER_NOTIFICATION_AUDIT_COLLECTION = "ownerNotificationAuditLogs";

export interface OwnerNotificationAuditEntry {
  action: string;
  notificationId?: string | null;
  deliveryId?: string | null;
  eventType?: string | null;
  actor: string;
  reason: string;
  outcome: "SUCCESS" | "FAILED" | "REJECTED";
  detail?: string | null;
}

/** Appends an audited administrative action for the notification subsystem. */
export async function recordOwnerNotificationAudit(
  entry: OwnerNotificationAuditEntry
): Promise<void> {
  const db = await getDb();
  await db
    .collection(OWNER_NOTIFICATION_AUDIT_COLLECTION)
    .insertOne({ ...entry, timestamp: new Date() });
}

const METRICS_DOC_ID = "counters";

/**
 * Increments the duplicate-prevented counter. Duplicates are otherwise not
 * persisted (the unique index rejects them), so this counter is how the admin
 * monitoring surface reports "duplicate events prevented".
 */
export async function incrementDuplicatePrevented(count = 1): Promise<void> {
  const db = await getDb();
  await db.collection(OWNER_NOTIFICATION_METRICS_COLLECTION).updateOne(
    { _id: METRICS_DOC_ID as unknown as ObjectId },
    { $inc: { duplicatesPrevented: count }, $set: { updatedAt: new Date() } },
    { upsert: true }
  );
}

export async function getDuplicatePreventedCount(): Promise<number> {
  const db = await getDb();
  const doc = await db
    .collection(OWNER_NOTIFICATION_METRICS_COLLECTION)
    .findOne({ _id: METRICS_DOC_ID as unknown as ObjectId });
  return Number(doc?.duplicatesPrevented || 0);
}

export const OWNER_NOTIFICATION_TEMPLATE_VERSION = "v1";

type NotificationDoc = OwnerNotificationRecord & { _id?: ObjectId };
type DeliveryDoc = OwnerNotificationDeliveryRecord & { _id?: ObjectId };

export async function ownerNotificationsCollection(
  db?: Db
): Promise<Collection<NotificationDoc>> {
  return (db || (await getDb())).collection<NotificationDoc>(
    OWNER_NOTIFICATIONS_COLLECTION
  );
}

export async function ownerNotificationDeliveriesCollection(
  db?: Db
): Promise<Collection<DeliveryDoc>> {
  return (db || (await getDb())).collection<DeliveryDoc>(
    OWNER_NOTIFICATION_DELIVERIES_COLLECTION
  );
}

let indexesEnsured = false;

/**
 * Creates the required indexes. Safe to call repeatedly.
 *
 * A unique index on `deduplicationKey` is what guarantees concurrent requests
 * cannot create the same notification twice, even under duplicate Cashfree
 * verifications or retried API calls.
 */
export async function ensureOwnerNotificationIndexes(db?: Db): Promise<void> {
  if (indexesEnsured && !db) return;
  const database = db || (await getDb());
  const notifications = database.collection<NotificationDoc>(
    OWNER_NOTIFICATIONS_COLLECTION
  );
  const deliveries = database.collection<DeliveryDoc>(
    OWNER_NOTIFICATION_DELIVERIES_COLLECTION
  );

  await Promise.all([
    notifications.createIndex(
      { deduplicationKey: 1 },
      { unique: true, name: "idx_owner_notifications_dedup_unique" }
    ),
    notifications.createIndex(
      { ownerId: 1, createdAt: -1 },
      { name: "idx_owner_notifications_owner_created" }
    ),
    notifications.createIndex(
      { eventType: 1, createdAt: -1 },
      { name: "idx_owner_notifications_event_created" }
    ),
    notifications.createIndex(
      { status: 1, scheduledAt: 1 },
      { name: "idx_owner_notifications_status_scheduled" }
    ),
    deliveries.createIndex(
      { notificationId: 1 },
      { name: "idx_owner_deliveries_notification" }
    ),
    deliveries.createIndex(
      { status: 1, nextAttemptAt: 1 },
      { name: "idx_owner_deliveries_status_next_attempt" }
    ),
    deliveries.createIndex(
      { processingLeaseUntil: 1 },
      { name: "idx_owner_deliveries_lease" }
    ),
    deliveries.createIndex(
      { eventType: 1, createdAt: -1 },
      { name: "idx_owner_deliveries_event_created" }
    ),
  ]);

  if (!db) indexesEnsured = true;
}

export interface InsertNotificationResult {
  notification: NotificationDoc;
  created: boolean;
}

/**
 * Atomically inserts a notification. Relies on the unique deduplication index:
 * a duplicate key error means the notification already exists and is returned
 * unchanged (never re-sent).
 */
export async function insertNotificationWithDeduplication(
  record: Omit<OwnerNotificationRecord, "_id"> & { _id?: ObjectId }
): Promise<InsertNotificationResult> {
  await ensureOwnerNotificationIndexes();
  const collection = await ownerNotificationsCollection();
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

export async function createDeliveryRecord(
  input: {
    notificationId: string;
    eventType: string;
    sender: string;
    recipient: string;
    status: OwnerNotificationStatus;
    maxAttempts: number;
    nextAttemptAt?: Date | null;
    isTest: boolean;
  }
): Promise<DeliveryDoc> {
  const collection = await ownerNotificationDeliveriesCollection();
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
  status: OwnerNotificationStatus,
  reason?: string | null
): Promise<void> {
  const collection = await ownerNotificationsCollection();
  await collection.updateOne(
    { _id: new ObjectId(notificationId) },
    {
      $set: {
        status,
        statusReason: reason ?? null,
        updatedAt: new Date(),
      },
    }
  );
}

/**
 * Atomically claims the next eligible delivery using a processing lease, so
 * concurrent workers can never process the same job twice.
 */
export async function claimNextEligibleDelivery(
  leaseMs: number
): Promise<{ delivery: DeliveryDoc; notification: NotificationDoc } | null> {
  const deliveries = await ownerNotificationDeliveriesCollection();
  const notifications = await ownerNotificationsCollection();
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
    // Orphaned delivery — release the lease permanently.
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
  const deliveries = await ownerNotificationDeliveriesCollection();
  const now = new Date();
  const result = await deliveries.updateMany(
    {
      status: "PROCESSING",
      processingLeaseUntil: { $lte: now },
    },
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
  update: Partial<OwnerNotificationDeliveryRecord> & { status: OwnerNotificationStatus }
): Promise<boolean> {
  const deliveries = await ownerNotificationDeliveriesCollection();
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
  const notifications = await ownerNotificationsCollection();
  return notifications
    .find({ status: "SCHEDULED", scheduledAt: { $lte: new Date() } })
    .sort({ scheduledAt: 1 })
    .limit(limit)
    .toArray();
}

export async function queueNotificationForDelivery(
  notificationId: ObjectId
): Promise<void> {
  const notifications = await ownerNotificationsCollection();
  const deliveries = await ownerNotificationDeliveriesCollection();
  await notifications.updateOne(
    { _id: notificationId, status: "SCHEDULED" },
    { $set: { status: "QUEUED", updatedAt: new Date() } }
  );
  await deliveries.updateOne(
    { notificationId: notificationId.toString(), status: "SCHEDULED" },
    { $set: { status: "QUEUED", nextAttemptAt: new Date(), updatedAt: new Date() } }
  );
}

/** Cancels a scheduled notification that is no longer relevant. */
export async function suppressNotification(
  notificationId: ObjectId,
  reason: string
): Promise<void> {
  const notifications = await ownerNotificationsCollection();
  const deliveries = await ownerNotificationDeliveriesCollection();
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

/**
 * Cancels pending scheduled notifications matching a filter, used when an
 * underlying booking is cancelled or rescheduled.
 */
export async function cancelScheduledNotifications(
  filter: Record<string, unknown>,
  reason: string
): Promise<number> {
  await ensureOwnerNotificationIndexes();
  const notifications = await ownerNotificationsCollection();
  const pending = await notifications
    .find({ ...filter, status: "SCHEDULED" })
    .project({ _id: 1 })
    .toArray();

  for (const doc of pending) {
    await suppressNotification(doc._id, reason);
  }
  return pending.length;
}

/** Removes records older than the approved retention window. */
export async function purgeExpiredOwnerNotifications(): Promise<{
  notifications: number;
  deliveries: number;
}> {
  const retentionDays = Number(process.env.OWNER_NOTIFICATION_RETENTION_DAYS || 180);
  if (!Number.isFinite(retentionDays) || retentionDays <= 0) {
    return { notifications: 0, deliveries: 0 };
  }
  const cutoff = new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
  const notifications = await ownerNotificationsCollection();
  const deliveries = await ownerNotificationDeliveriesCollection();

  const notificationResult = await notifications.deleteMany({
    createdAt: { $lt: cutoff },
    status: { $in: ["SMTP_ACCEPTED", "DELIVERED", "PERMANENTLY_FAILED", "SUPPRESSED", "BOUNCED"] },
  });
  const deliveryResult = await deliveries.deleteMany({
    createdAt: { $lt: cutoff },
    status: { $in: ["SMTP_ACCEPTED", "DELIVERED", "PERMANENTLY_FAILED", "SUPPRESSED", "BOUNCED"] },
  });

  return {
    notifications: notificationResult.deletedCount,
    deliveries: deliveryResult.deletedCount,
  };
}
