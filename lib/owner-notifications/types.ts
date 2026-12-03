/**
 * Owner Email Notification System — shared types.
 *
 * This subsystem is completely independent from the existing customer-facing
 * booking notification system (lib/services/notifications/*) and from the
 * existing website email transport (lib/services/email.ts).
 */

export type OwnerNotificationCategory =
  | "ACCOUNT_SECURITY"
  | "PROPERTY_MANAGEMENT"
  | "BOOKING_RESERVATION"
  | "PAYMENT_FINANCE"
  | "AVAILABILITY_PRICING"
  | "DEALS_PROMOTIONS"
  | "REVIEWS_COMMUNICATION"
  | "ADMINISTRATION";

export type NotificationPriority = "critical" | "high" | "medium" | "low";

/**
 * Preference class controls whether an owner may opt out of an email.
 * Essential account security and legally required communications must never
 * be disabled by an owner preference.
 */
export type PreferenceClass =
  | "MANDATORY"
  | "ESSENTIAL_TRANSACTIONAL"
  | "OPTIONAL_REMINDER"
  | "OPTIONAL_REPORT"
  | "OPTIONAL_PROMOTIONAL";

export type DeliveryMode = "immediate" | "scheduled";

export type OwnerNotificationStatus =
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

export interface OwnerNotificationDefinition {
  eventType: string;
  category: OwnerNotificationCategory;
  priority: NotificationPriority;
  subjectTemplate: string;
  templateId: string;
  deliveryMode: DeliveryMode;
  preferenceClass: PreferenceClass;
  /** Whether the owning registry entry is allowed to run at all. */
  enabled: boolean;
  /** Names of feature dependencies. Any non-empty list means the trigger is blocked. */
  requiredDependencies: string[];
  /** Owner Dashboard route used for the primary call to action (may be null). */
  dashboardRoute: string | null;
}

/** Notification document persisted in `ownerNotifications`. */
export interface OwnerNotificationRecord {
  eventType: string;
  eventId: string;
  category: OwnerNotificationCategory;
  priority: NotificationPriority;
  preferenceClass: PreferenceClass;

  ownerId: string;
  ownerEmail: string;

  propertyId?: string | null;
  bookingId?: string | null;
  paymentId?: string | null;
  dealId?: string | null;
  settlementId?: string | null;
  reviewId?: string | null;
  inquiryId?: string | null;

  subject: string;
  templateId: string;
  templateVersion: string;

  payload: Record<string, unknown>;

  deduplicationKey: string;

  status: OwnerNotificationStatus;
  statusReason?: string | null;

  scheduledAt?: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Delivery document persisted in `ownerNotificationDeliveries`. */
export interface OwnerNotificationDeliveryRecord {
  notificationId: string;
  eventType: string;
  sender: string;
  recipient: string;

  status: OwnerNotificationStatus;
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

export interface RecordOwnerEventInput {
  eventType: string;
  /** Stable identifier of the underlying business event (used for deduplication). */
  eventId: string;
  ownerId: string;
  ownerEmail?: string;
  propertyId?: string | null;
  bookingId?: string | null;
  paymentId?: string | null;
  dealId?: string | null;
  settlementId?: string | null;
  reviewId?: string | null;
  inquiryId?: string | null;
  /** Optional additional dedup discriminator (e.g. transition id, period). */
  deduplicationDiscriminator?: string;
  payload?: Record<string, unknown>;
  /** When set the notification is persisted with SCHEDULED status. */
  scheduledAt?: Date;
  /** Skip delivery but still record coverage (used for consolidated events). */
  recordOnly?: boolean;
  recordOnlyReason?: string;
  /** Explicit opt-in for re-notification (never bypasses dedup by default). */
  forceNewEvent?: boolean;
}

export interface RecordOwnerEventResult {
  recorded: boolean;
  deliveryQueued: boolean;
  notificationId?: string;
  reason?: string;
}
