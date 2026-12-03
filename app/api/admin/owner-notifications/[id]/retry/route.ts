import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { getMaxAttempts, OWNER_NOTIFICATION_MAX_ATTEMPTS_DEFAULT } from "@/lib/owner-notifications/retry-policy";
import {
  ownerNotificationDeliveriesCollection,
  ownerNotificationsCollection,
  recordOwnerNotificationAudit,
} from "@/lib/owner-notifications/persistence";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Statuses that must never be retried (already accepted or in-flight). */
const NON_RETRYABLE = new Set([
  "SMTP_ACCEPTED",
  "DELIVERED",
  "QUEUED",
  "RETRY_SCHEDULED",
  "PROCESSING",
  "BOUNCED",
]);

/**
 * Audited administrative retry of an eligible failed delivery. Never
 * re-sends an email already accepted by SMTP.
 */
export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const unauthorized = requireAdmin(request);
  if (unauthorized) return unauthorized;

  const { id } = await context.params;
  if (!ObjectId.isValid(id)) {
    return NextResponse.json({ error: "Invalid notification id" }, { status: 400 });
  }

  let reason = "Administrative retry";
  try {
    const body = await request.json();
    if (typeof body?.reason === "string" && body.reason.trim()) {
      reason = body.reason.trim().slice(0, 300);
    }
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
  } catch {
    /* body is optional */
  }

  const notifications = await ownerNotificationsCollection();
  const deliveries = await ownerNotificationDeliveriesCollection();

  const notification = await notifications.findOne({ _id: new ObjectId(id) });
  if (!notification) {
    return NextResponse.json({ error: "Notification not found" }, { status: 404 });
  }

  const delivery = await deliveries.findOne({ notificationId: id });
  if (!delivery) {
    return NextResponse.json({ error: "Delivery record not found" }, { status: 404 });
  }

  if (NON_RETRYABLE.has(delivery.status)) {
    await recordOwnerNotificationAudit({
      action: "RETRY_OWNER_NOTIFICATION",
      notificationId: id,
      deliveryId: delivery._id!.toString(),
      eventType: notification.eventType,
      actor: "admin",
      reason,
      outcome: "REJECTED",
      detail: `Not retryable in status ${delivery.status}`,
    });
    return NextResponse.json(
      { error: `Delivery cannot be retried in status ${delivery.status}` },
      { status: 409 }
    );
  }

  if (delivery.status === "SUPPRESSED" && String(delivery.lastErrorCode || "").includes("DELIVERY_DISABLED")) {
    return NextResponse.json(
      { error: "Delivery is disabled pending approval" },
      { status: 409 }
    );
  }

  const now = new Date();
  await deliveries.updateOne(
    { _id: delivery._id },
    {
      $set: {
        status: "RETRY_SCHEDULED",
        attemptCount: 0,
        maxAttempts: getMaxAttempts() || OWNER_NOTIFICATION_MAX_ATTEMPTS_DEFAULT,
        nextAttemptAt: now,
        processingLeaseUntil: null,
        claimToken: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        updatedAt: now,
      },
    }
  );
  await notifications.updateOne(
    { _id: new ObjectId(id) },
    { $set: { status: "RETRY_SCHEDULED", statusReason: `ADMIN_RETRY: ${reason}`, updatedAt: now } }
  );

  await recordOwnerNotificationAudit({
    action: "RETRY_OWNER_NOTIFICATION",
    notificationId: id,
    deliveryId: delivery._id!.toString(),
    eventType: notification.eventType,
    actor: "admin",
    reason,
    outcome: "SUCCESS",
  });

  return NextResponse.json({ success: true, notificationId: id }, { status: 200 });
}
