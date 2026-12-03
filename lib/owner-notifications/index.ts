/**
 * Owner Email Notification System — public API.
 *
 * Domain integrations should import `recordOwnerEventSafely` (and the retry /
 * scheduler helpers) from here. Everything in this subsystem is independent
 * from the existing website email transport.
 */
export * from "./types";
export * from "./event-types";
export * from "./registry";
export * from "./recipient-resolver";
export * from "./notification-service";
export * from "./deduplication";
export * from "./retry-policy";
export * from "./transport";
export * from "./persistence";
export * from "./preferences";
export * from "./delivery-worker";
export * from "./scheduler";
export * from "./escaping";
export * from "./payload-validation";
export { previewAllNotifications, previewNotification } from "./preview";
export {
  renderOwnerNotificationEmail,
  buildInformationRows,
  getOwnerDashboardUrl,
} from "./templates/renderer";
