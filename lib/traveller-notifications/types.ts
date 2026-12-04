/**
 * Traveller Email Notification System — shared types.
 *
 * This subsystem is deliberately isolated from:
 *   - the owner notification system (lib/owner-notifications/*)  — UNTOUCHED
 *   - the existing website/contact email transport (lib/services/email.ts is REUSED, not changed)
 *
 * It extends the existing traveller notification engine (lib/services/notifications/*)
 * without altering the preserved 10 booking notification flows.
 */

export type TravellerNotificationCategory =
  | "ACCOUNT_SECURITY"
  | "BOOKING_RESERVATION"
  | "PAYMENTS_INVOICES"
  | "CANCELLATION_REFUND"
  | "CHECKIN_STAY_CHECKOUT"
  | "REVIEWS_FEEDBACK"
  | "ENQUIRIES_SUPPORT"
  | "WISHLIST_ADMINISTRATION";

export type TravellerNotificationPriority = "critical" | "high" | "medium" | "low";

/**
 * Preference class controls whether a traveller may opt out.
 * Essential account security and transactional communications must never be
 * disabled by optional marketing preferences (spec §29).
 */
export type TravellerPreferenceClass =
  | "MANDATORY"
  | "ESSENTIAL_TRANSACTIONAL"
  | "OPTIONAL_REMINDER"
  | "OPTIONAL_PROMOTIONAL";

export type TravellerDeliveryMode = "immediate" | "scheduled";

export type TravellerNotificationStatus =
  | "QUEUED"
  | "SCHEDULED"
  | "PROCESSING"
  | "SMTP_ACCEPTED"
  | "RETRY_SCHEDULED"
  | "PERMANENTLY_FAILED"
  | "SUPPRESSED"
  | "BOUNCED"
  | "DELIVERED"
  | "DELIVERY_UNCERTAIN";

export interface TravellerNotificationDefinition {
  eventType: string;
  category: TravellerNotificationCategory;
  priority: TravellerNotificationPriority;
  /** Subject line; may contain {{placeholders}} resolved at render time. */
  subjectTemplate: string;
  templateId: string;
  deliveryMode: TravellerDeliveryMode;
  preferenceClass: TravellerPreferenceClass;
  /** Whether the trigger is allowed to run. False when dependencies are unmet. */
  enabled: boolean;
  /** Non-empty => underlying business feature missing; trigger stays disabled. */
  requiredDependencies: string[];
  /** Traveller dashboard / website route for the primary CTA (may be null). */
  actionRoute: string | null;
  /** True for the 10 previously-covered notifications that map to existing code. */
  preservesExisting: boolean;
}

/** Notification document persisted in `travellerNotifications`. */
export interface TravellerNotificationRecord {
  eventType: string;
  eventId: string;
  category: TravellerNotificationCategory;
  priority: TravellerNotificationPriority;
  preferenceClass: TravellerPreferenceClass;

  travellerId: string | null;
  travellerEmail: string;

  bookingId?: string | null;
  paymentId?: string | null;
  propertyId?: string | null;
  reviewId?: string | null;
  enquiryId?: string | null;
  supportTicketId?: string | null;

  subject: string;
  templateId: string;
  templateVersion: string;

  validatedPayload: Record<string, unknown>;

  deduplicationKey: string;

  status: TravellerNotificationStatus;
  statusReason?: string | null;

  scheduledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Delivery document persisted in `travellerNotificationDeliveries`. */
export interface TravellerNotificationDeliveryRecord {
  notificationId: string;
  eventType: string;
  sender: string;
  recipient: string;

  status: TravellerNotificationStatus;
  attemptCount: number;
  maxAttempts: number;

  nextAttemptAt?: Date | null;
  lastAttemptAt?: Date | null;
  processingLeaseUntil?: Date | null;
  claimToken?: string | null;

  smtpMessageId?: string | null;
  lastErrorCode?: string | null;
  lastErrorMessage?: string | null;

  acceptedAt?: Date | null;
  deliveredAt?: Date | null;

  isTest: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface RecordTravellerEventInput {
  eventType: string;
  /** Stable identifier of the underlying business event (used for deduplication). */
  eventId: string;
  travellerEmail: string;
  travellerId?: string | null;
  bookingId?: string | null;
  paymentId?: string | null;
  propertyId?: string | null;
  reviewId?: string | null;
  enquiryId?: string | null;
  supportTicketId?: string | null;
  /** Optional extra dedup discriminator (e.g. reminder cycle, modification revision). */
  deduplicationDiscriminator?: string;
  /** Server-authored payload only; never trust client-supplied payloads. */
  payload?: Record<string, unknown>;
  /** When set, the notification is persisted with SCHEDULED status. */
  scheduledAt?: Date;
  /** Record coverage without queueing a delivery (consolidated events). */
  recordOnly?: boolean;
  recordOnlyReason?: string;
}

export interface RecordTravellerEventResult {
  recorded: boolean;
  deliveryQueued: boolean;
  notificationId?: string;
  reason?: string;
}
