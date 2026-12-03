/**
 * Next.js instrumentation hook.
 *
 * Starts an in-process sweep for the owner email notification system so queued
 * notifications and due scheduled reminders are promoted/delivered without
 * requiring an external cron caller. The sweep is a no-op unless owner
 * notification delivery is enabled, and can be tuned or disabled via env:
 *
 *   OWNER_NOTIFICATION_WORKER_INTERVAL_MS  (default 60000, set 0 to disable)
 */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const intervalMs = Number(
    process.env.OWNER_NOTIFICATION_WORKER_INTERVAL_MS ?? "60000"
  );
  if (!Number.isFinite(intervalMs) || intervalMs <= 0) return;

  const { runOwnerNotificationScheduler } = await import(
    "@/lib/owner-notifications/scheduler"
  );
  const { runOwnerNotificationWorker } = await import(
    "@/lib/owner-notifications/delivery-worker"
  );

  const sweep = async () => {
    try {
      await runOwnerNotificationScheduler(50);
      await runOwnerNotificationWorker(50);
    } catch (error) {
      console.error("[owner-notifications] inline worker sweep failed:", error);
    }
  };

  // Flush anything already queued, then keep sweeping on the interval.
  setTimeout(sweep, 5000).unref?.();
  setInterval(sweep, intervalMs).unref?.();
}
