/**
 * Owner Email Notification System — strongly typed centralized event registry.
 *
 * Every one of the 82 approved notification types is registered here with its
 * category, priority, subject, template id, delivery mode, preference class and
 * the exact feature dependencies it needs in order to be triggered.
 *
 * `requiredDependencies` being non-empty means the underlying business feature
 * does not exist yet; the definition is registered and its email template is
 * available, but the trigger stays safely disabled.
 */
import type { OwnerNotificationDefinition } from "./types";
import {
  OWNER_NOTIFICATION_CATEGORY_METADATA,
  OWNER_NOTIFICATION_TOTAL_EXPECTED,
  type OwnerNotificationEvent,
} from "./event-types";

const DASHBOARD = "/owner/dashboard";
const LOGIN = "/owner/auth/login";
const PROPERTIES = "/owner/properties";
const PROPERTIES_ADD = "/owner/properties/add";
const BOOKINGS = "/owner/bookings";
const REVENUE = "/owner/revenue";
const DEALS = "/owner/deals";
const PROFILE_PERSONAL = "/owner/profile?tab=personal";
const PROFILE_KYC = "/owner/profile?tab=kyc";
const PROFILE_BANK = "/owner/profile?tab=bank";

function def(
  eventType: OwnerNotificationEvent,
  category: OwnerNotificationDefinition["category"],
  priority: OwnerNotificationDefinition["priority"],
  subjectTemplate: string,
  deliveryMode: OwnerNotificationDefinition["deliveryMode"],
  preferenceClass: OwnerNotificationDefinition["preferenceClass"],
  dashboardRoute: string | null,
  requiredDependencies: string[] = []
): OwnerNotificationDefinition {
  return {
    eventType,
    category,
    priority,
    subjectTemplate,
    templateId: `owner.${eventType.toLowerCase()}`,
    deliveryMode,
    preferenceClass,
    enabled: requiredDependencies.length === 0,
    requiredDependencies,
    dashboardRoute,
  };
}

export const OWNER_NOTIFICATION_REGISTRY: Record<
  OwnerNotificationEvent,
  OwnerNotificationDefinition
> = {
  // ---------------------------------------------------------------- A (10)
  OWNER_WELCOME: def(
    "OWNER_WELCOME",
    "ACCOUNT_SECURITY",
    "high",
    "Welcome to Yatra Expertz — Your Partner Account Is Ready",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  OWNER_LOGIN_SUCCESS: def(
    "OWNER_LOGIN_SUCCESS",
    "ACCOUNT_SECURITY",
    "high",
    "Successful Login to Your Yatra Expertz Owner Account",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  OWNER_NEW_DEVICE_LOGIN: def(
    "OWNER_NEW_DEVICE_LOGIN",
    "ACCOUNT_SECURITY",
    "high",
    "New Device Login Detected on Your Owner Account",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  OWNER_SUSPICIOUS_LOGIN: def(
    "OWNER_SUSPICIOUS_LOGIN",
    "ACCOUNT_SECURITY",
    "critical",
    "Security Alert — Suspicious Login Activity Detected",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  OWNER_PASSWORD_RESET: def(
    "OWNER_PASSWORD_RESET",
    "ACCOUNT_SECURITY",
    "critical",
    "Reset Your Yatra Expertz Owner Account Password",
    "immediate",
    "MANDATORY",
    LOGIN,
    ["owner_password_reset_request_workflow"]
  ),
  OWNER_PASSWORD_CHANGED: def(
    "OWNER_PASSWORD_CHANGED",
    "ACCOUNT_SECURITY",
    "critical",
    "Your Owner Account Password Has Been Changed",
    "immediate",
    "MANDATORY",
    LOGIN
  ),
  OWNER_EMAIL_CHANGED: def(
    "OWNER_EMAIL_CHANGED",
    "ACCOUNT_SECURITY",
    "critical",
    "Your Registered Email Address Has Been Updated",
    "immediate",
    "MANDATORY",
    PROFILE_PERSONAL,
    ["owner_email_change_workflow"]
  ),
  OWNER_PROFILE_UPDATED: def(
    "OWNER_PROFILE_UPDATED",
    "ACCOUNT_SECURITY",
    "medium",
    "Your Owner Profile Has Been Updated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROFILE_PERSONAL
  ),
  OWNER_ACCOUNT_SUSPENDED: def(
    "OWNER_ACCOUNT_SUSPENDED",
    "ACCOUNT_SECURITY",
    "critical",
    "Important — Your Owner Account Has Been Suspended",
    "immediate",
    "MANDATORY",
    null
  ),
  OWNER_ACCOUNT_REACTIVATED: def(
    "OWNER_ACCOUNT_REACTIVATED",
    "ACCOUNT_SECURITY",
    "high",
    "Your Yatra Expertz Owner Account Has Been Reactivated",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),

  // ---------------------------------------------------------------- B (12)
  PROPERTY_SUBMITTED: def(
    "PROPERTY_SUBMITTED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Your Property Has Been Successfully Submitted",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_UNDER_REVIEW: def(
    "PROPERTY_UNDER_REVIEW",
    "PROPERTY_MANAGEMENT",
    "medium",
    "Your Property Is Under Review",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_APPROVED: def(
    "PROPERTY_APPROVED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Congratulations! Your Property Has Been Approved",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_REJECTED: def(
    "PROPERTY_REJECTED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Important — Your Property Submission Has Been Rejected",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_CHANGES_REQUIRED: def(
    "PROPERTY_CHANGES_REQUIRED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Action Required — Updates Needed for Your Property",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_PUBLISHED: def(
    "PROPERTY_PUBLISHED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Your Property Is Now Live on Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_UNPUBLISHED: def(
    "PROPERTY_UNPUBLISHED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Your Property Has Been Unpublished",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_UPDATED: def(
    "PROPERTY_UPDATED",
    "PROPERTY_MANAGEMENT",
    "medium",
    "Your Property Information Has Been Updated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_SUSPENDED: def(
    "PROPERTY_SUSPENDED",
    "PROPERTY_MANAGEMENT",
    "critical",
    "Important — Your Property Has Been Suspended",
    "immediate",
    "MANDATORY",
    PROPERTIES
  ),
  PROPERTY_REACTIVATED: def(
    "PROPERTY_REACTIVATED",
    "PROPERTY_MANAGEMENT",
    "high",
    "Your Property Has Been Reactivated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  PROPERTY_INCOMPLETE_REMINDER: def(
    "PROPERTY_INCOMPLETE_REMINDER",
    "PROPERTY_MANAGEMENT",
    "medium",
    "Complete Your Property Listing on Yatra Expertz",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROPERTIES_ADD,
    ["property_completeness_scan_generator"]
  ),
  PROPERTY_VERIFICATION_STATUS: def(
    "PROPERTY_VERIFICATION_STATUS",
    "PROPERTY_MANAGEMENT",
    "medium",
    "Your Property Verification Status Has Changed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES,
    ["property_verification_workflow"]
  ),

  // ---------------------------------------------------------------- C (13)
  BOOKING_RECEIVED: def(
    "BOOKING_RECEIVED",
    "BOOKING_RESERVATION",
    "high",
    "New Booking Received — {{propertyName}}",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_ADVANCE_RECEIVED: def(
    "BOOKING_ADVANCE_RECEIVED",
    "BOOKING_RESERVATION",
    "high",
    "Advance Payment Received for Your Booking",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_FULL_PAYMENT_RECEIVED: def(
    "BOOKING_FULL_PAYMENT_RECEIVED",
    "BOOKING_RESERVATION",
    "high",
    "Full Payment Received for Your Booking",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_MODIFIED: def(
    "BOOKING_MODIFIED",
    "BOOKING_RESERVATION",
    "high",
    "Booking Updated — Please Review the Changes",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_CANCELLED: def(
    "BOOKING_CANCELLED",
    "BOOKING_RESERVATION",
    "high",
    "Booking Cancellation Notification",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_UPCOMING_CHECKIN: def(
    "BOOKING_UPCOMING_CHECKIN",
    "BOOKING_RESERVATION",
    "high",
    "Upcoming Guest Check-In — Tomorrow",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS
  ),
  BOOKING_TODAY_CHECKIN: def(
    "BOOKING_TODAY_CHECKIN",
    "BOOKING_RESERVATION",
    "high",
    "Guest Check-In Scheduled for Today",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS
  ),
  BOOKING_UPCOMING_CHECKOUT: def(
    "BOOKING_UPCOMING_CHECKOUT",
    "BOOKING_RESERVATION",
    "medium",
    "Upcoming Guest Check-Out — Tomorrow",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS
  ),
  BOOKING_TODAY_CHECKOUT: def(
    "BOOKING_TODAY_CHECKOUT",
    "BOOKING_RESERVATION",
    "medium",
    "Guest Check-Out Scheduled for Today",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS
  ),
  BOOKING_COMPLETED: def(
    "BOOKING_COMPLETED",
    "BOOKING_RESERVATION",
    "medium",
    "Guest Stay Successfully Completed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_GUEST_NO_SHOW: def(
    "BOOKING_GUEST_NO_SHOW",
    "BOOKING_RESERVATION",
    "high",
    "Guest No-Show Recorded for Your Booking",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["booking_no_show_workflow"]
  ),
  BOOKING_PROPERTY_INQUIRY: def(
    "BOOKING_PROPERTY_INQUIRY",
    "BOOKING_RESERVATION",
    "high",
    "New Traveller Inquiry for Your Property",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  BOOKING_PENDING_ACTION: def(
    "BOOKING_PENDING_ACTION",
    "BOOKING_RESERVATION",
    "high",
    "Action Required — Pending Booking Update",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS,
    ["booking_pending_action_workflow"]
  ),

  // ---------------------------------------------------------------- D (12)
  PAYMENT_CONFIRMED: def(
    "PAYMENT_CONFIRMED",
    "PAYMENT_FINANCE",
    "high",
    "Booking Payment Successfully Verified",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVENUE
  ),
  PAYMENT_OUTSTANDING: def(
    "PAYMENT_OUTSTANDING",
    "PAYMENT_FINANCE",
    "high",
    "Reminder — Outstanding Booking Payment",
    "scheduled",
    "OPTIONAL_REMINDER",
    BOOKINGS,
    ["outstanding_payment_reminder_generator"]
  ),
  PAYMENT_FAILED: def(
    "PAYMENT_FAILED",
    "PAYMENT_FINANCE",
    "high",
    "Booking Payment Failure Notification",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  SETTLEMENT_INITIATED: def(
    "SETTLEMENT_INITIATED",
    "PAYMENT_FINANCE",
    "high",
    "Your Property Settlement Has Been Initiated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVENUE,
    ["settlement_lifecycle_workflow"]
  ),
  SETTLEMENT_COMPLETED: def(
    "SETTLEMENT_COMPLETED",
    "PAYMENT_FINANCE",
    "high",
    "Your Property Settlement Has Been Completed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVENUE,
    ["settlement_lifecycle_workflow"]
  ),
  SETTLEMENT_FAILED: def(
    "SETTLEMENT_FAILED",
    "PAYMENT_FINANCE",
    "critical",
    "Important — Property Settlement Failed",
    "immediate",
    "MANDATORY",
    REVENUE,
    ["settlement_lifecycle_workflow"]
  ),
  REFUND_REQUESTED: def(
    "REFUND_REQUESTED",
    "PAYMENT_FINANCE",
    "high",
    "Refund Request Received for Your Booking",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["refund_lifecycle_workflow"]
  ),
  REFUND_PROCESSED: def(
    "REFUND_PROCESSED",
    "PAYMENT_FINANCE",
    "high",
    "Booking Refund Successfully Processed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["refund_lifecycle_workflow"]
  ),
  COMMISSION_STATEMENT: def(
    "COMMISSION_STATEMENT",
    "PAYMENT_FINANCE",
    "medium",
    "Your Yatra Expertz Commission Statement Is Available",
    "scheduled",
    "OPTIONAL_REPORT",
    REVENUE,
    ["commission_statement_generator"]
  ),
  MONTHLY_EARNINGS_REPORT: def(
    "MONTHLY_EARNINGS_REPORT",
    "PAYMENT_FINANCE",
    "medium",
    "Your Monthly Property Earnings Report",
    "scheduled",
    "OPTIONAL_REPORT",
    REVENUE,
    ["monthly_earnings_report_generator"]
  ),
  OWNER_INVOICE_GENERATED: def(
    "OWNER_INVOICE_GENERATED",
    "PAYMENT_FINANCE",
    "medium",
    "Your New Yatra Expertz Invoice Is Available",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVENUE,
    ["owner_invoice_generator"]
  ),
  OWNER_BANK_DETAILS_CHANGED: def(
    "OWNER_BANK_DETAILS_CHANGED",
    "PAYMENT_FINANCE",
    "critical",
    "Security Alert — Your Bank Details Have Been Updated",
    "immediate",
    "MANDATORY",
    PROFILE_BANK
  ),

  // ---------------------------------------------------------------- E (9)
  ROOM_LOW_AVAILABILITY: def(
    "ROOM_LOW_AVAILABILITY",
    "AVAILABILITY_PRICING",
    "high",
    "Low Room Availability Alert for Your Property",
    "immediate",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["room_availability_tracking"]
  ),
  PROPERTY_SOLD_OUT: def(
    "PROPERTY_SOLD_OUT",
    "AVAILABILITY_PRICING",
    "high",
    "Your Property Is Sold Out for Selected Dates",
    "immediate",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["per_date_inventory_tracking"]
  ),
  AVAILABILITY_CALENDAR_REMINDER: def(
    "AVAILABILITY_CALENDAR_REMINDER",
    "AVAILABILITY_PRICING",
    "medium",
    "Reminder — Update Your Availability Calendar",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["availability_calendar_write_api"]
  ),
  ROOM_ADDED: def(
    "ROOM_ADDED",
    "AVAILABILITY_PRICING",
    "medium",
    "New Room Successfully Added to Your Property",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  ROOM_REMOVED: def(
    "ROOM_REMOVED",
    "AVAILABILITY_PRICING",
    "medium",
    "Room Removed from Your Property",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  ROOM_PRICE_UPDATED: def(
    "ROOM_PRICE_UPDATED",
    "AVAILABILITY_PRICING",
    "medium",
    "Your Property Room Pricing Has Been Updated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  SEASONAL_PRICING_REMINDER: def(
    "SEASONAL_PRICING_REMINDER",
    "AVAILABILITY_PRICING",
    "medium",
    "Reminder — Upcoming Seasonal Pricing Period",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["seasonal_pricing_workflow"]
  ),
  SEASONAL_PRICING_EXPIRED: def(
    "SEASONAL_PRICING_EXPIRED",
    "AVAILABILITY_PRICING",
    "low",
    "Your Seasonal Pricing Period Has Ended",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["seasonal_pricing_workflow"]
  ),
  INVENTORY_CONFLICT: def(
    "INVENTORY_CONFLICT",
    "AVAILABILITY_PRICING",
    "critical",
    "Urgent — Inventory or Availability Conflict Detected",
    "immediate",
    "MANDATORY",
    BOOKINGS,
    ["inventory_conflict_detection"]
  ),

  // ---------------------------------------------------------------- F (9)
  DEAL_CREATED: def(
    "DEAL_CREATED",
    "DEALS_PROMOTIONS",
    "medium",
    "Your New Property Deal Has Been Created",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    DEALS
  ),
  DEAL_PUBLISHED: def(
    "DEAL_PUBLISHED",
    "DEALS_PROMOTIONS",
    "medium",
    "Your Property Deal Is Now Published",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    DEALS
  ),
  DEAL_ACTIVATED: def(
    "DEAL_ACTIVATED",
    "DEALS_PROMOTIONS",
    "medium",
    "Your Property Deal Is Now Active",
    "scheduled",
    "OPTIONAL_REMINDER",
    DEALS
  ),
  DEAL_EXPIRING_SOON: def(
    "DEAL_EXPIRING_SOON",
    "DEALS_PROMOTIONS",
    "medium",
    "Reminder — Your Deal Expires in 48 Hours",
    "scheduled",
    "OPTIONAL_REMINDER",
    DEALS
  ),
  DEAL_EXPIRED: def(
    "DEAL_EXPIRED",
    "DEALS_PROMOTIONS",
    "medium",
    "Your Property Deal Has Expired",
    "scheduled",
    "OPTIONAL_REMINDER",
    DEALS
  ),
  DEAL_PAUSED: def(
    "DEAL_PAUSED",
    "DEALS_PROMOTIONS",
    "medium",
    "Your Property Deal Has Been Paused",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    DEALS
  ),
  DEAL_DISABLED_BY_ADMIN: def(
    "DEAL_DISABLED_BY_ADMIN",
    "DEALS_PROMOTIONS",
    "high",
    "Important — Your Deal Has Been Disabled",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    DEALS
  ),
  DEAL_BOOKING_RECEIVED: def(
    "DEAL_BOOKING_RECEIVED",
    "DEALS_PROMOTIONS",
    "high",
    "Great News! You Received a Booking Through Your Deal",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS
  ),
  DEAL_PERFORMANCE_REPORT: def(
    "DEAL_PERFORMANCE_REPORT",
    "DEALS_PROMOTIONS",
    "low",
    "Your Property Deal Performance Report",
    "scheduled",
    "OPTIONAL_REPORT",
    DEALS,
    ["deal_performance_analytics"]
  ),

  // ---------------------------------------------------------------- G (8)
  REVIEW_RECEIVED: def(
    "REVIEW_RECEIVED",
    "REVIEWS_COMMUNICATION",
    "medium",
    "Your Property Has Received a New Guest Review",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  REVIEW_POSITIVE: def(
    "REVIEW_POSITIVE",
    "REVIEWS_COMMUNICATION",
    "low",
    "Congratulations! Your Property Received a Positive Review",
    "immediate",
    "OPTIONAL_REMINDER",
    PROPERTIES
  ),
  REVIEW_NEGATIVE: def(
    "REVIEW_NEGATIVE",
    "REVIEWS_COMMUNICATION",
    "high",
    "Attention Required — New Low-Rating Guest Review",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROPERTIES
  ),
  REVIEW_UNANSWERED_REMINDER: def(
    "REVIEW_UNANSWERED_REMINDER",
    "REVIEWS_COMMUNICATION",
    "medium",
    "Reminder — Respond to Your Guest Review",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROPERTIES,
    ["review_reply_workflow"]
  ),
  GUEST_MESSAGE_RECEIVED: def(
    "GUEST_MESSAGE_RECEIVED",
    "REVIEWS_COMMUNICATION",
    "medium",
    "You Have Received a New Guest Message",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["guest_messaging_workflow"]
  ),
  CUSTOMER_COMPLAINT_RECEIVED: def(
    "CUSTOMER_COMPLAINT_RECEIVED",
    "REVIEWS_COMMUNICATION",
    "high",
    "Important — New Customer Complaint Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["complaint_workflow"]
  ),
  CUSTOMER_COMPLAINT_RESOLVED: def(
    "CUSTOMER_COMPLAINT_RESOLVED",
    "REVIEWS_COMMUNICATION",
    "medium",
    "Customer Complaint Successfully Resolved",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKINGS,
    ["complaint_workflow"]
  ),
  OWNER_SUPPORT_TICKET_RESPONSE: def(
    "OWNER_SUPPORT_TICKET_RESPONSE",
    "REVIEWS_COMMUNICATION",
    "medium",
    "New Response to Your Yatra Expertz Support Ticket",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    ["owner_support_ticket_workflow"]
  ),

  // ---------------------------------------------------------------- H (9)
  ADMIN_ANNOUNCEMENT: def(
    "ADMIN_ANNOUNCEMENT",
    "ADMINISTRATION",
    "medium",
    "Important Announcement from Yatra Expertz",
    "immediate",
    "OPTIONAL_PROMOTIONAL",
    DASHBOARD,
    ["admin_announcement_system"]
  ),
  TERMS_UPDATED: def(
    "TERMS_UPDATED",
    "ADMINISTRATION",
    "high",
    "Important Update to Our Terms and Conditions",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    ["terms_management_workflow"]
  ),
  POLICY_UPDATED: def(
    "POLICY_UPDATED",
    "ADMINISTRATION",
    "high",
    "Important Yatra Expertz Policy Update",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    ["admin_policy_management"]
  ),
  MAINTENANCE_ANNOUNCEMENT: def(
    "MAINTENANCE_ANNOUNCEMENT",
    "ADMINISTRATION",
    "high",
    "Scheduled Maintenance Notification",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    ["admin_announcement_system"]
  ),
  PLATFORM_FEATURE_ANNOUNCEMENT: def(
    "PLATFORM_FEATURE_ANNOUNCEMENT",
    "ADMINISTRATION",
    "low",
    "Discover New Features in Your Owner Dashboard",
    "immediate",
    "OPTIONAL_PROMOTIONAL",
    DASHBOARD,
    ["admin_announcement_system"]
  ),
  DOCUMENT_EXPIRY_REMINDER: def(
    "DOCUMENT_EXPIRY_REMINDER",
    "ADMINISTRATION",
    "high",
    "Reminder — Your Required Document Is Expiring Soon",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROFILE_KYC,
    ["document_expiry_tracking"]
  ),
  OWNER_VERIFICATION_REMINDER: def(
    "OWNER_VERIFICATION_REMINDER",
    "ADMINISTRATION",
    "medium",
    "Action Required — Complete Your Owner Verification",
    "scheduled",
    "OPTIONAL_REMINDER",
    PROFILE_KYC,
    ["owner_verification_workflow"]
  ),
  OWNER_VERIFICATION_APPROVED: def(
    "OWNER_VERIFICATION_APPROVED",
    "ADMINISTRATION",
    "high",
    "Your Owner Verification Has Been Approved",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROFILE_KYC,
    ["owner_verification_workflow"]
  ),
  OWNER_VERIFICATION_REJECTED: def(
    "OWNER_VERIFICATION_REJECTED",
    "ADMINISTRATION",
    "high",
    "Important — Your Owner Verification Requires Attention",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    PROFILE_KYC,
    ["owner_verification_workflow"]
  ),
};

export const OWNER_NOTIFICATION_EVENT_TYPES = Object.keys(
  OWNER_NOTIFICATION_REGISTRY
) as OwnerNotificationEvent[];

export function getOwnerNotificationDefinition(
  eventType: string
): OwnerNotificationDefinition | undefined {
  return OWNER_NOTIFICATION_REGISTRY[eventType as OwnerNotificationEvent];
}

export function isOwnerNotificationEvent(
  eventType: string
): eventType is OwnerNotificationEvent {
  return Object.prototype.hasOwnProperty.call(
    OWNER_NOTIFICATION_REGISTRY,
    eventType
  );
}

export interface RegistryCoverageReport {
  total: number;
  expected: number;
  byCategory: Record<
    string,
    { label: string; expected: number; registered: number; enabled: number; blocked: number }
  >;
  enabled: number;
  blocked: number;
  problems: string[];
}

/**
 * Validates the registry against the approved baseline: exactly 82 unique
 * events with the approved per-category counts, unique ids and complete fields.
 */
export function validateRegistryCoverage(): RegistryCoverageReport {
  const problems: string[] = [];
  const byCategory: RegistryCoverageReport["byCategory"] = {};

  for (const [category, meta] of Object.entries(
    OWNER_NOTIFICATION_CATEGORY_METADATA
  )) {
    byCategory[category] = {
      label: meta.label,
      expected: meta.expected,
      registered: 0,
      enabled: 0,
      blocked: 0,
    };
  }

  const seen = new Set<string>();
  let enabled = 0;
  let blocked = 0;

  for (const [eventType, definition] of Object.entries(
    OWNER_NOTIFICATION_REGISTRY
  )) {
    if (seen.has(eventType)) problems.push(`Duplicate event identifier: ${eventType}`);
    seen.add(eventType);

    if (definition.eventType !== eventType) {
      problems.push(`Registry key/event mismatch: ${eventType}`);
    }
    if (!definition.subjectTemplate) {
      problems.push(`Missing subject template: ${eventType}`);
    }
    if (!definition.templateId) {
      problems.push(`Missing template id: ${eventType}`);
    }
    if (
      definition.deliveryMode === "immediate" &&
      definition.requiredDependencies.length === 0 &&
      !definition.enabled
    ) {
      problems.push(`Immediate event unexpectedly disabled: ${eventType}`);
    }

    const bucket = byCategory[definition.category];
    if (!bucket) {
      problems.push(`Unknown category on ${eventType}: ${definition.category}`);
      continue;
    }
    bucket.registered += 1;
    if (definition.enabled) {
      bucket.enabled += 1;
      enabled += 1;
    } else {
      bucket.blocked += 1;
      blocked += 1;
    }
  }

  for (const [category, bucket] of Object.entries(byCategory)) {
    if (bucket.registered !== bucket.expected) {
      problems.push(
        `Category ${category} expected ${bucket.expected} but registered ${bucket.registered}`
      );
    }
  }

  const total = OWNER_NOTIFICATION_EVENT_TYPES.length;
  if (total !== OWNER_NOTIFICATION_TOTAL_EXPECTED) {
    problems.push(
      `Total expected ${OWNER_NOTIFICATION_TOTAL_EXPECTED} but registered ${total}`
    );
  }

  return {
    total,
    expected: OWNER_NOTIFICATION_TOTAL_EXPECTED,
    byCategory,
    enabled,
    blocked,
    problems,
  };
}
