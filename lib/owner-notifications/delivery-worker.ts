/**
 * Owner Email Notification System — durable delivery worker.
 *
 * Claims eligible deliveries with an atomic lease, renders the branded email
 * from the persisted notification record and sends it through the dedicated
 * partners@yatraexpertz.com transport. Never sends through the existing website
 * mailbox and never claims success ("DELIVERED") without delivery feedback —
 * an SMTP acceptance is recorded as SMTP_ACCEPTED.
 */
import {
  claimNextEligibleDelivery,
  markNotificationStatus,
  recoverStaleDeliveries,
  updateDeliveryOutcome,
} from "./persistence";
import { getMaxAttempts, classifySmtpError, computeRetryDecision } from "./retry-policy";
import { renderOwnerNotificationEmail } from "./templates/renderer";
import {
  getOwnerNotificationReplyTo,
  getOwnerNotificationSender,
  getOwnerNotificationTransport,
  isOwnerNotificationDeliveryEnabled,
} from "./transport";

const LEASE_MS = 2 * 60_000;

export interface WorkerRunSummary {
  enabled: boolean;
  recovered: number;
  processed: number;
  accepted: number;
  retried: number;
  failed: number;
  uncertain: number;
  reason?: string;
}

/** Detects connection failures that may have happened after SMTP acceptance. */
function isPossiblyAcceptedAfterFailure(error: { code?: string; message?: string }): boolean {
  const message = (error?.message || "").toLowerCase();
  const code = error?.code || "";
  if (["ECONNRESET", "ESOCKET", "ECONNECTION"].includes(code)) return true;
  return /connection (closed|reset)|socket hang up|connection lost after|unexpected socket close/.test(
    message
  );
}

/**
 * Processes a bounded batch of due deliveries. Returns a summary suitable for
 * cron logging and admin monitoring.
 */
export async function runOwnerNotificationWorker(
  batchSize = 25
): Promise<WorkerRunSummary> {
  const summary: WorkerRunSummary = {
    enabled: false,
    recovered: 0,
    processed: 0,
    accepted: 0,
    retried: 0,
    failed: 0,
    uncertain: 0,
  };

  if (!isOwnerNotificationDeliveryEnabled()) {
    summary.reason = "DELIVERY_DISABLED_PENDING_APPROVAL";
    return summary;
  }

  summary.enabled = true;
  summary.recovered = await recoverStaleDeliveries();

  const maxAttempts = getMaxAttempts();

  for (let i = 0; i < batchSize; i += 1) {
    const claimed = await claimNextEligibleDelivery(LEASE_MS);
    if (!claimed) break;

    const { delivery, notification } = claimed;
    summary.processed += 1;

    const claimToken = delivery.claimToken || "";
    const deliveryId = delivery._id!;
    const attemptCount = delivery.attemptCount;

    try {
      const rendered = renderOwnerNotificationEmail(
        notification.eventType,
        notification.payload,
        { subjectPrefix: delivery.isTest ? "[TEST] " : "" }
      );

      const from = getOwnerNotificationSender();
      const replyTo = getOwnerNotificationReplyTo();

      const info = await getOwnerNotificationTransport().sendMail({
        from,
        to: delivery.recipient,
        replyTo: replyTo || undefined,
        subject: rendered.subject,
        html: rendered.html,
        text: rendered.text,
        headers: {
          "X-Yatra-Notification-Event": notification.eventType,
          "X-Yatra-Notification-Id": notification._id!.toString(),
        },
      });

      await updateDeliveryOutcome(deliveryId, claimToken, {
        status: "SMTP_ACCEPTED",
        attemptCount,
        smtpMessageId: info.messageId || null,
        lastErrorCode: null,
        lastErrorMessage: null,
        acceptedAt: new Date(),
        nextAttemptAt: null,
      });
      await markNotificationStatus(notification._id!.toString(), "SMTP_ACCEPTED");
      summary.accepted += 1;
    } catch (error: unknown) {
      const err = error as { code?: string; message?: string };

      if (isPossiblyAcceptedAfterFailure(err)) {
        // SMTP cannot guarantee exactly-once delivery — never auto-duplicate.
        await updateDeliveryOutcome(deliveryId, claimToken, {
          status: "DELIVERY_UNCERTAIN",
          attemptCount,
          lastErrorCode: "DELIVERY_UNCERTAIN",
          lastErrorMessage: (err.message || "").slice(0, 300),
          nextAttemptAt: null,
        });
        await markNotificationStatus(
          notification._id!.toString(),
          "DELIVERY_UNCERTAIN",
          "SMTP connection dropped after possible acceptance; reconciliation required"
        );
        summary.uncertain += 1;
        continue;
      }

      const classified = classifySmtpError(err);
      const decision = computeRetryDecision({
        attemptCount,
        retryable: classified.retryable,
        rateLimited: classified.rateLimited,
      });

      if (decision.retry && attemptCount < maxAttempts) {
        await updateDeliveryOutcome(deliveryId, claimToken, {
          status: "RETRY_SCHEDULED",
          attemptCount,
          lastErrorCode: classified.code,
          lastErrorMessage: (err.message || "").slice(0, 300),
          nextAttemptAt: decision.nextAttemptAt || new Date(Date.now() + 60_000),
        });
        await markNotificationStatus(
          notification._id!.toString(),
          "RETRY_SCHEDULED",
          decision.reason
        );
        summary.retried += 1;
      } else {
        await updateDeliveryOutcome(deliveryId, claimToken, {
          status: "PERMANENTLY_FAILED",
          attemptCount,
          lastErrorCode: classified.code,
          lastErrorMessage: (err.message || "").slice(0, 300),
          nextAttemptAt: null,
        });
        await markNotificationStatus(
          notification._id!.toString(),
          "PERMANENTLY_FAILED",
          decision.reason
        );
        summary.failed += 1;
      }
    }
  }

  return summary;
}
