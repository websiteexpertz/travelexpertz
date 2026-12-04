/**
 * Traveller Email Notification System — strongly typed centralized event registry.
 *
 * Every one of the 65 approved traveller notification types is registered here
 * with its category, priority, subject, template id, delivery mode, preference
 * class and the exact feature dependencies it needs in order to be triggered.
 *
 * `requiredDependencies` being non-empty means the underlying business feature
 * does not exist yet OR has not been verified; the definition is registered and
 * its email template is available, but the trigger stays safely disabled
 * (spec §5, §7, §16). This mirrors the proven owner notification registry.
 */
import type {
  TravellerNotificationCategory,
  TravellerDeliveryMode,
  TravellerNotificationDefinition,
  TravellerNotificationPriority,
  TravellerPreferenceClass,
} from "./types";
import {
  TRAVELLER_NOTIFICATION_CATEGORY_METADATA,
  TRAVELLER_NOTIFICATION_TOTAL_EXPECTED,
  type TravellerNotificationEvent,
} from "./event-types";

// Verified existing traveller-facing routes (do not invent routes — spec §18).
const DASHBOARD = "/traveller";
const BOOKING = "/booking";
const REVIEW = "/review";
const WISHLIST = "/traveller";
const SUPPORT = "/traveller";
const DEALS = "/deals";
const POLICIES = "/terms-and-conditions";

function def(
  eventType: TravellerNotificationEvent,
  category: TravellerNotificationCategory,
  priority: TravellerNotificationPriority,
  subjectTemplate: string,
  deliveryMode: TravellerDeliveryMode,
  preferenceClass: TravellerPreferenceClass,
  actionRoute: string | null,
  options: { preservesExisting?: boolean; requiredDependencies?: string[] } = {}
): TravellerNotificationDefinition {
  const requiredDependencies = options.requiredDependencies || [];
  return {
    eventType,
    category,
    priority,
    subjectTemplate,
    templateId: `traveller.${eventType.toLowerCase()}`,
    deliveryMode,
    preferenceClass,
    enabled: requiredDependencies.length === 0,
    requiredDependencies,
    actionRoute,
    preservesExisting: options.preservesExisting || false,
  };
}

export const TRAVELLER_NOTIFICATION_REGISTRY: Record<
  TravellerNotificationEvent,
  TravellerNotificationDefinition
> = {
  // =================================================================
  // Preserved 10 — implemented by lib/services/notifications/* (spec §6)
  // =================================================================
  TRAVELLER_BOOKING_CONFIRMATION: def(
    "TRAVELLER_BOOKING_CONFIRMATION",
    "BOOKING_RESERVATION",
    "high",
    "Booking Confirmed: {{propertyName}} [{{bookingReference}}] — Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_BOOKING_VOUCHER: def(
    "TRAVELLER_BOOKING_VOUCHER",
    "BOOKING_RESERVATION",
    "high",
    "Your Booking Voucher — {{bookingReference}} | Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_CHECKIN_REMINDER_48H: def(
    "TRAVELLER_CHECKIN_REMINDER_48H",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Check-In Reminder — Your Stay at {{propertyName}} Begins in 48 Hours",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_CHECKIN_REMINDER_24H: def(
    "TRAVELLER_CHECKIN_REMINDER_24H",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Check-In Reminder — Your Stay at {{propertyName}} Begins Tomorrow",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_CHECKIN_REMINDER_2H: def(
    "TRAVELLER_CHECKIN_REMINDER_2H",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Check-In Reminder — Your Stay at {{propertyName}} Begins in 2 Hours",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_BOOKING_CANCELLED: def(
    "TRAVELLER_BOOKING_CANCELLED",
    "CANCELLATION_REFUND",
    "high",
    "Your Yatra Expertz Booking Has Been Cancelled",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_BOOKING_RESCHEDULED: def(
    "TRAVELLER_BOOKING_RESCHEDULED",
    "BOOKING_RESERVATION",
    "high",
    "Booking Rescheduled — {{bookingReference}} | Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_CHECKOUT_THANK_YOU: def(
    "TRAVELLER_CHECKOUT_THANK_YOU",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Thank You for Staying with Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_FINAL_INVOICE: def(
    "TRAVELLER_FINAL_INVOICE",
    "PAYMENTS_INVOICES",
    "high",
    "Your Final Invoice — {{bookingReference}} | Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { preservesExisting: true }
  ),
  TRAVELLER_REVIEW_INVITATION: def(
    "TRAVELLER_REVIEW_INVITATION",
    "REVIEWS_FEEDBACK",
    "medium",
    "Share Your Experience at {{propertyName}}",
    "immediate",
    "OPTIONAL_REMINDER",
    REVIEW,
    { preservesExisting: true }
  ),

  // =================================================================
  // A. Account & Security (10 additional)
  // =================================================================
  TRAVELLER_WELCOME: def(
    "TRAVELLER_WELCOME",
    "ACCOUNT_SECURITY",
    "high",
    "Welcome to Yatra Expertz — Your Journey Begins Here",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  TRAVELLER_EMAIL_VERIFICATION: def(
    "TRAVELLER_EMAIL_VERIFICATION",
    "ACCOUNT_SECURITY",
    "high",
    "Verify Your Yatra Expertz Email Address",
    "immediate",
    "MANDATORY",
    null
  ),
  TRAVELLER_LOGIN_SUCCESS: def(
    "TRAVELLER_LOGIN_SUCCESS",
    "ACCOUNT_SECURITY",
    "high",
    "Successful Login to Your Yatra Expertz Account",
    "immediate",
    "MANDATORY",
    DASHBOARD
  ),
  TRAVELLER_NEW_DEVICE_LOGIN: def(
    "TRAVELLER_NEW_DEVICE_LOGIN",
    "ACCOUNT_SECURITY",
    "high",
    "New Device Login Detected on Your Account",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    { requiredDependencies: ["traveller_device_recognition"] }
  ),
  TRAVELLER_SUSPICIOUS_LOGIN: def(
    "TRAVELLER_SUSPICIOUS_LOGIN",
    "ACCOUNT_SECURITY",
    "critical",
    "Security Alert — Suspicious Login Activity Detected",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    { requiredDependencies: ["traveller_suspicious_login_detection"] }
  ),
  TRAVELLER_PASSWORD_RESET: def(
    "TRAVELLER_PASSWORD_RESET",
    "ACCOUNT_SECURITY",
    "critical",
    "Reset Your Yatra Expertz Account Password",
    "immediate",
    "MANDATORY",
    null
  ),
  TRAVELLER_PASSWORD_CHANGED: def(
    "TRAVELLER_PASSWORD_CHANGED",
    "ACCOUNT_SECURITY",
    "critical",
    "Your Yatra Expertz Password Has Been Changed",
    "immediate",
    "MANDATORY",
    null
  ),
  TRAVELLER_EMAIL_CHANGED: def(
    "TRAVELLER_EMAIL_CHANGED",
    "ACCOUNT_SECURITY",
    "critical",
    "Your Registered Email Address Has Been Updated",
    "immediate",
    "MANDATORY",
    DASHBOARD,
    { requiredDependencies: ["traveller_email_change_workflow"] }
  ),
  TRAVELLER_PROFILE_UPDATED: def(
    "TRAVELLER_PROFILE_UPDATED",
    "ACCOUNT_SECURITY",
    "medium",
    "Your Yatra Expertz Profile Has Been Updated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    DASHBOARD
  ),
  TRAVELLER_ACCOUNT_CLOSED: def(
    "TRAVELLER_ACCOUNT_CLOSED",
    "ACCOUNT_SECURITY",
    "high",
    "Your Yatra Expertz Account Has Been Closed",
    "immediate",
    "MANDATORY",
    null,
    { requiredDependencies: ["traveller_account_closure_workflow"] }
  ),

  // =================================================================
  // B. Booking & Reservation (7 additional)
  // =================================================================
  TRAVELLER_BOOKING_PENDING: def(
    "TRAVELLER_BOOKING_PENDING",
    "BOOKING_RESERVATION",
    "high",
    "Your Yatra Expertz Booking Is Awaiting Confirmation",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_BOOKING_MODIFICATION_REQUESTED: def(
    "TRAVELLER_BOOKING_MODIFICATION_REQUESTED",
    "BOOKING_RESERVATION",
    "high",
    "We Have Received Your Booking Modification Request",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["booking_modification_request_workflow"] }
  ),
  TRAVELLER_BOOKING_MODIFICATION_REJECTED: def(
    "TRAVELLER_BOOKING_MODIFICATION_REJECTED",
    "BOOKING_RESERVATION",
    "high",
    "Update Regarding Your Booking Modification Request",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["booking_modification_request_workflow"] }
  ),
  TRAVELLER_PROPERTY_UNABLE_TO_HONOUR: def(
    "TRAVELLER_PROPERTY_UNABLE_TO_HONOUR",
    "BOOKING_RESERVATION",
    "critical",
    "Important Update Regarding Your Upcoming Reservation",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["property_unable_to_honour_workflow"] }
  ),
  TRAVELLER_ALTERNATIVE_PROPERTY_OFFERED: def(
    "TRAVELLER_ALTERNATIVE_PROPERTY_OFFERED",
    "BOOKING_RESERVATION",
    "high",
    "Alternative Accommodation Available for Your Booking",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["alternative_property_offer_workflow"] }
  ),
  TRAVELLER_ALTERNATIVE_BOOKING_CONFIRMED: def(
    "TRAVELLER_ALTERNATIVE_BOOKING_CONFIRMED",
    "BOOKING_RESERVATION",
    "high",
    "Your Alternative Booking Has Been Confirmed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["alternative_property_offer_workflow"] }
  ),
  TRAVELLER_BOOKING_HOLD_EXPIRED: def(
    "TRAVELLER_BOOKING_HOLD_EXPIRED",
    "BOOKING_RESERVATION",
    "medium",
    "Your Booking Reservation Hold Has Expired",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["booking_hold_expiry_scheduler"] }
  ),

  // =================================================================
  // C. Payments & Invoices (8 additional)
  // =================================================================
  TRAVELLER_ADVANCE_PAYMENT_RECEIVED: def(
    "TRAVELLER_ADVANCE_PAYMENT_RECEIVED",
    "PAYMENTS_INVOICES",
    "high",
    "Your Booking Advance Payment Has Been Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_FULL_PAYMENT_RECEIVED: def(
    "TRAVELLER_FULL_PAYMENT_RECEIVED",
    "PAYMENTS_INVOICES",
    "high",
    "Your Booking Has Been Fully Paid",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_OUTSTANDING_PAYMENT_REMINDER: def(
    "TRAVELLER_OUTSTANDING_PAYMENT_REMINDER",
    "PAYMENTS_INVOICES",
    "medium",
    "Reminder — Outstanding Payment for Your Booking",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["payment_due_date_scheduler"] }
  ),
  TRAVELLER_REMAINING_PAYMENT_RECEIVED: def(
    "TRAVELLER_REMAINING_PAYMENT_RECEIVED",
    "PAYMENTS_INVOICES",
    "high",
    "Your Remaining Booking Payment Has Been Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["balance_payment_workflow"] }
  ),
  TRAVELLER_PAYMENT_PENDING: def(
    "TRAVELLER_PAYMENT_PENDING",
    "PAYMENTS_INVOICES",
    "medium",
    "Your Booking Payment Is Awaiting Verification",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["payment_pending_verification_state"] }
  ),
  TRAVELLER_PAYMENT_FAILED: def(
    "TRAVELLER_PAYMENT_FAILED",
    "PAYMENTS_INVOICES",
    "high",
    "Your Yatra Expertz Payment Was Unsuccessful",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_PAYMENT_RECEIPT: def(
    "TRAVELLER_PAYMENT_RECEIPT",
    "PAYMENTS_INVOICES",
    "medium",
    "Your Yatra Expertz Payment Receipt",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["payment_receipt_generation"] }
  ),
  TRAVELLER_INVOICE_CORRECTED: def(
    "TRAVELLER_INVOICE_CORRECTED",
    "PAYMENTS_INVOICES",
    "high",
    "Your Updated Booking Invoice Is Available",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["invoice_correction_workflow"] }
  ),

  // =================================================================
  // D. Cancellation & Refund (5 additional)
  // =================================================================
  TRAVELLER_CANCELLATION_REQUESTED: def(
    "TRAVELLER_CANCELLATION_REQUESTED",
    "CANCELLATION_REFUND",
    "high",
    "We Have Received Your Booking Cancellation Request",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    // No genuine "pending cancellation request awaiting approval" workflow yet
    // exists: a cancellation request currently transitions the booking straight
    // to `cancelled` (see Scenario B / TRAVELLER_BOOKING_CANCELLED). This event
    // stays registered but disabled until that pending-request workflow exists.
    { requiredDependencies: ["cancellation_request_approval_workflow"] }
  ),
  TRAVELLER_CANCELLATION_REJECTED: def(
    "TRAVELLER_CANCELLATION_REJECTED",
    "CANCELLATION_REFUND",
    "high",
    "Update Regarding Your Cancellation Request",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["cancellation_rejection_workflow"] }
  ),
  TRAVELLER_REFUND_INITIATED: def(
    "TRAVELLER_REFUND_INITIATED",
    "CANCELLATION_REFUND",
    "high",
    "Your Yatra Expertz Refund Has Been Initiated",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["refund_processing_workflow"] }
  ),
  TRAVELLER_REFUND_COMPLETED: def(
    "TRAVELLER_REFUND_COMPLETED",
    "CANCELLATION_REFUND",
    "high",
    "Your Booking Refund Has Been Successfully Processed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["refund_processing_workflow"] }
  ),
  TRAVELLER_REFUND_FAILED_DELAYED: def(
    "TRAVELLER_REFUND_FAILED_DELAYED",
    "CANCELLATION_REFUND",
    "high",
    "Important Update Regarding Your Booking Refund",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["refund_processing_workflow"] }
  ),

  // =================================================================
  // E. Check-In, Stay & Checkout (4 additional)
  // =================================================================
  TRAVELLER_CHECKIN_SUCCESS: def(
    "TRAVELLER_CHECKIN_SUCCESS",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Welcome! Your Check-In Has Been Successfully Completed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_UPCOMING_CHECKOUT: def(
    "TRAVELLER_UPCOMING_CHECKOUT",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Reminder — Your Upcoming Property Check-Out",
    "scheduled",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_STAY_COMPLETED: def(
    "TRAVELLER_STAY_COMPLETED",
    "CHECKIN_STAY_CHECKOUT",
    "medium",
    "Thank You for Completing Your Stay with Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING
  ),
  TRAVELLER_GUEST_NO_SHOW: def(
    "TRAVELLER_GUEST_NO_SHOW",
    "CHECKIN_STAY_CHECKOUT",
    "high",
    "Important Update Regarding Your Missed Check-In",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    BOOKING,
    { requiredDependencies: ["guest_no_show_workflow"] }
  ),

  // =================================================================
  // F. Reviews & Feedback (4 additional)
  // =================================================================
  TRAVELLER_REVIEW_REMINDER: def(
    "TRAVELLER_REVIEW_REMINDER",
    "REVIEWS_FEEDBACK",
    "low",
    "We Would Love to Hear About Your Recent Stay",
    "scheduled",
    "OPTIONAL_REMINDER",
    REVIEW
  ),
  TRAVELLER_REVIEW_SUBMITTED: def(
    "TRAVELLER_REVIEW_SUBMITTED",
    "REVIEWS_FEEDBACK",
    "medium",
    "Thank You for Sharing Your Experience",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVIEW
  ),
  TRAVELLER_REVIEW_PUBLISHED: def(
    "TRAVELLER_REVIEW_PUBLISHED",
    "REVIEWS_FEEDBACK",
    "medium",
    "Your Property Review Has Been Published",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVIEW
  ),
  TRAVELLER_REVIEW_REJECTED: def(
    "TRAVELLER_REVIEW_REJECTED",
    "REVIEWS_FEEDBACK",
    "medium",
    "Update Regarding Your Submitted Property Review",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    REVIEW
  ),

  // =================================================================
  // G. Enquiries & Customer Support (10 additional)
  // =================================================================
  TRAVELLER_CONTACT_ACKNOWLEDGEMENT: def(
    "TRAVELLER_CONTACT_ACKNOWLEDGEMENT",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Thank You for Contacting Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    { requiredDependencies: ["contact_form_submission"] }
  ),
  TRAVELLER_PROPERTY_ENQUIRY_RECEIVED: def(
    "TRAVELLER_PROPERTY_ENQUIRY_RECEIVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "We Have Received Your Property Enquiry",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null
  ),
  TRAVELLER_FLIGHT_ENQUIRY_RECEIVED: def(
    "TRAVELLER_FLIGHT_ENQUIRY_RECEIVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Flight Enquiry Has Been Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null
  ),
  TRAVELLER_BUS_ENQUIRY_RECEIVED: def(
    "TRAVELLER_BUS_ENQUIRY_RECEIVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Bus Enquiry Has Been Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null
  ),
  TRAVELLER_PACKAGE_ENQUIRY_RECEIVED: def(
    "TRAVELLER_PACKAGE_ENQUIRY_RECEIVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Tour Package Enquiry Has Been Received",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null
  ),
  TRAVELLER_TRAVEL_QUOTATION_RECEIVED: def(
    "TRAVELLER_TRAVEL_QUOTATION_RECEIVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Personalized Yatra Expertz Travel Quotation",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    { requiredDependencies: ["travel_quotation_workflow"] }
  ),
  TRAVELLER_ENQUIRY_CLOSED: def(
    "TRAVELLER_ENQUIRY_CLOSED",
    "ENQUIRIES_SUPPORT",
    "low",
    "Update — Your Travel Enquiry Has Been Closed",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    { requiredDependencies: ["enquiry_lifecycle_status"] }
  ),
  TRAVELLER_SUPPORT_TICKET_CREATED: def(
    "TRAVELLER_SUPPORT_TICKET_CREATED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Yatra Expertz Support Ticket Has Been Created",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    SUPPORT
  ),
  TRAVELLER_SUPPORT_TICKET_RESPONSE: def(
    "TRAVELLER_SUPPORT_TICKET_RESPONSE",
    "ENQUIRIES_SUPPORT",
    "medium",
    "New Response to Your Yatra Expertz Support Ticket",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    SUPPORT,
    { requiredDependencies: ["support_ticket_admin_response_workflow"] }
  ),
  TRAVELLER_SUPPORT_TICKET_RESOLVED: def(
    "TRAVELLER_SUPPORT_TICKET_RESOLVED",
    "ENQUIRIES_SUPPORT",
    "medium",
    "Your Support Request Has Been Resolved",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    SUPPORT,
    { requiredDependencies: ["support_ticket_admin_resolution_workflow"] }
  ),

  // =================================================================
  // H. Wishlist, Offers & Administration (7 additional)
  // =================================================================
  TRAVELLER_WISHLIST_PRICE_DROP: def(
    "TRAVELLER_WISHLIST_PRICE_DROP",
    "WISHLIST_ADMINISTRATION",
    "low",
    "Price Drop Alert — A Property on Your Wishlist",
    "immediate",
    "OPTIONAL_PROMOTIONAL",
    WISHLIST,
    { requiredDependencies: ["wishlist_price_monitoring"] }
  ),
  TRAVELLER_WISHLIST_AVAILABILITY: def(
    "TRAVELLER_WISHLIST_AVAILABILITY",
    "WISHLIST_ADMINISTRATION",
    "low",
    "Good News! Your Saved Property Is Now Available",
    "immediate",
    "OPTIONAL_PROMOTIONAL",
    WISHLIST,
    { requiredDependencies: ["wishlist_availability_monitoring"] }
  ),
  TRAVELLER_SAVED_DEAL_EXPIRING: def(
    "TRAVELLER_SAVED_DEAL_EXPIRING",
    "WISHLIST_ADMINISTRATION",
    "low",
    "Reminder — An Offer on Your Saved Property Is Ending Soon",
    "scheduled",
    "OPTIONAL_PROMOTIONAL",
    DEALS,
    { requiredDependencies: ["saved_deal_expiry_scheduler"] }
  ),
  TRAVELLER_EXCLUSIVE_OFFERS: def(
    "TRAVELLER_EXCLUSIVE_OFFERS",
    "WISHLIST_ADMINISTRATION",
    "low",
    "Discover Exclusive Travel Offers from Yatra Expertz",
    "immediate",
    "OPTIONAL_PROMOTIONAL",
    DEALS,
    { requiredDependencies: ["traveller_notification_preferences"] }
  ),
  TRAVELLER_TERMS_POLICY_UPDATED: def(
    "TRAVELLER_TERMS_POLICY_UPDATED",
    "WISHLIST_ADMINISTRATION",
    "medium",
    "Important Update to Yatra Expertz Terms and Policies",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    POLICIES,
    { requiredDependencies: ["policy_update_publishing_workflow"] }
  ),
  TRAVELLER_MAINTENANCE_ANNOUNCEMENT: def(
    "TRAVELLER_MAINTENANCE_ANNOUNCEMENT",
    "WISHLIST_ADMINISTRATION",
    "medium",
    "Scheduled Website Maintenance Notification",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    { requiredDependencies: ["admin_broadcast_workflow"] }
  ),
  TRAVELLER_IMPORTANT_ANNOUNCEMENT: def(
    "TRAVELLER_IMPORTANT_ANNOUNCEMENT",
    "WISHLIST_ADMINISTRATION",
    "medium",
    "Important Announcement from Yatra Expertz",
    "immediate",
    "ESSENTIAL_TRANSACTIONAL",
    null,
    { requiredDependencies: ["admin_broadcast_workflow"] }
  ),
};

export function getTravellerNotificationDefinition(
  eventType: string
): TravellerNotificationDefinition | undefined {
  return TRAVELLER_NOTIFICATION_REGISTRY[eventType as TravellerNotificationEvent];
}

export function listTravellerNotificationEvents(): TravellerNotificationEvent[] {
  return Object.keys(
    TRAVELLER_NOTIFICATION_REGISTRY
  ) as TravellerNotificationEvent[];
}

export {
  TRAVELLER_NOTIFICATION_CATEGORY_METADATA,
  TRAVELLER_NOTIFICATION_TOTAL_EXPECTED,
};
export type { TravellerNotificationEvent };
