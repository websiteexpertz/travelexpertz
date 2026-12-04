/**
 * Traveller Email Notification System — curated public surface.
 *
 * Domain integrations (auth routes, booking routes, payment verification,
 * enquiry/support handlers) should import ONLY from this barrel.
 */

// Types
export type {
  TravellerNotificationCategory,
  TravellerNotificationPriority,
  TravellerPreferenceClass,
  TravellerDeliveryMode,
  TravellerNotificationStatus,
  TravellerNotificationDefinition,
  TravellerNotificationRecord,
  TravellerNotificationDeliveryRecord,
  RecordTravellerEventInput,
  RecordTravellerEventResult,
} from "./types";

// Event identifiers + metadata
export {
  TRAVELLER_NOTIFICATION_CATEGORY_METADATA,
  TRAVELLER_NOTIFICATION_TOTAL_EXPECTED,
  TRAVELLER_NOTIFICATION_SENDER_NAME,
  TRAVELLER_NOTIFICATION_SENDER_EMAIL,
  TRAVELLER_NOTIFICATION_SUPPORT_EMAIL,
} from "./event-types";
export type { TravellerNotificationEvent } from "./event-types";

// Registry
export {
  TRAVELLER_NOTIFICATION_REGISTRY,
  getTravellerNotificationDefinition,
  listTravellerNotificationEvents,
} from "./registry";

// Dispatch
export {
  recordTravellerEvent,
  recordTravellerEventSafely,
  SUPPRESSION_REASONS,
} from "./notification-service";

// Rendering + transport (for tests, previews and the worker)
export { renderTravellerNotificationEmail } from "./templates/renderer";
export {
  getTravellerNotificationSender,
  isTravellerNotificationDeliveryEnabled,
  isTravellerNotificationSmtpConfigured,
  isTravellerNotificationTestMode,
  resolveTravellerRecipient,
  sendTravellerMail,
} from "./transport";

// Domain integration helpers (fire-safe emitter wrappers)
export * from "./integrations";

// Scheduling helpers
export {
  cancelTravellerScheduledNotifications,
  computeReviewReminderTime,
  computeUpcomingCheckoutTime,
  promoteDueScheduledNotifications,
  runTravellerNotificationScheduler,
} from "./scheduler";

// Worker + scheduling helpers
export { runTravellerDeliveryCycle } from "./delivery-worker";
export {
  cancelScheduledNotifications,
  ensureTravellerNotificationIndexes,
  getDuplicatePreventedCount,
  TRAVELLER_NOTIFICATIONS_COLLECTION,
  TRAVELLER_NOTIFICATION_DELIVERIES_COLLECTION,
} from "./persistence";

// Recipient resolution
export {
  resolveTravellerById,
  resolveTravellerByEmail,
  verifyTravellerResourceRelationship,
} from "./recipient-resolver";
