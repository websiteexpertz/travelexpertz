/**
 * Traveller Email Notification System — canonical event identifiers.
 *
 * 65 approved traveller notification types across eight categories
 * (10 previously covered + 55 additional).
 */
import type { TravellerNotificationCategory } from "./types";

export type TravellerNotificationEvent =
  // ——— Preserved 10 (map to the existing lib/services/notifications implementation) ———
  | "TRAVELLER_BOOKING_CONFIRMATION"
  | "TRAVELLER_BOOKING_VOUCHER"
  | "TRAVELLER_CHECKIN_REMINDER_48H"
  | "TRAVELLER_CHECKIN_REMINDER_24H"
  | "TRAVELLER_CHECKIN_REMINDER_2H"
  | "TRAVELLER_BOOKING_CANCELLED"
  | "TRAVELLER_BOOKING_RESCHEDULED"
  | "TRAVELLER_CHECKOUT_THANK_YOU"
  | "TRAVELLER_FINAL_INVOICE"
  | "TRAVELLER_REVIEW_INVITATION"
  // ——— A. Account & Security (10 additional) ———
  | "TRAVELLER_WELCOME"
  | "TRAVELLER_EMAIL_VERIFICATION"
  | "TRAVELLER_LOGIN_SUCCESS"
  | "TRAVELLER_NEW_DEVICE_LOGIN"
  | "TRAVELLER_SUSPICIOUS_LOGIN"
  | "TRAVELLER_PASSWORD_RESET"
  | "TRAVELLER_PASSWORD_CHANGED"
  | "TRAVELLER_EMAIL_CHANGED"
  | "TRAVELLER_PROFILE_UPDATED"
  | "TRAVELLER_ACCOUNT_CLOSED"
  // ——— B. Booking & Reservation (7 additional) ———
  | "TRAVELLER_BOOKING_PENDING"
  | "TRAVELLER_BOOKING_MODIFICATION_REQUESTED"
  | "TRAVELLER_BOOKING_MODIFICATION_REJECTED"
  | "TRAVELLER_PROPERTY_UNABLE_TO_HONOUR"
  | "TRAVELLER_ALTERNATIVE_PROPERTY_OFFERED"
  | "TRAVELLER_ALTERNATIVE_BOOKING_CONFIRMED"
  | "TRAVELLER_BOOKING_HOLD_EXPIRED"
  // ——— C. Payments & Invoices (8 additional) ———
  | "TRAVELLER_ADVANCE_PAYMENT_RECEIVED"
  | "TRAVELLER_FULL_PAYMENT_RECEIVED"
  | "TRAVELLER_OUTSTANDING_PAYMENT_REMINDER"
  | "TRAVELLER_REMAINING_PAYMENT_RECEIVED"
  | "TRAVELLER_PAYMENT_PENDING"
  | "TRAVELLER_PAYMENT_FAILED"
  | "TRAVELLER_PAYMENT_RECEIPT"
  | "TRAVELLER_INVOICE_CORRECTED"
  // ——— D. Cancellation & Refund (5 additional) ———
  | "TRAVELLER_CANCELLATION_REQUESTED"
  | "TRAVELLER_CANCELLATION_REJECTED"
  | "TRAVELLER_REFUND_INITIATED"
  | "TRAVELLER_REFUND_COMPLETED"
  | "TRAVELLER_REFUND_FAILED_DELAYED"
  // ——— E. Check-In, Stay & Checkout (4 additional) ———
  | "TRAVELLER_CHECKIN_SUCCESS"
  | "TRAVELLER_UPCOMING_CHECKOUT"
  | "TRAVELLER_STAY_COMPLETED"
  | "TRAVELLER_GUEST_NO_SHOW"
  // ——— F. Reviews & Feedback (4 additional) ———
  | "TRAVELLER_REVIEW_REMINDER"
  | "TRAVELLER_REVIEW_SUBMITTED"
  | "TRAVELLER_REVIEW_PUBLISHED"
  | "TRAVELLER_REVIEW_REJECTED"
  // ——— G. Enquiries & Customer Support (10 additional) ———
  | "TRAVELLER_CONTACT_ACKNOWLEDGEMENT"
  | "TRAVELLER_PROPERTY_ENQUIRY_RECEIVED"
  | "TRAVELLER_FLIGHT_ENQUIRY_RECEIVED"
  | "TRAVELLER_BUS_ENQUIRY_RECEIVED"
  | "TRAVELLER_PACKAGE_ENQUIRY_RECEIVED"
  | "TRAVELLER_TRAVEL_QUOTATION_RECEIVED"
  | "TRAVELLER_ENQUIRY_CLOSED"
  | "TRAVELLER_SUPPORT_TICKET_CREATED"
  | "TRAVELLER_SUPPORT_TICKET_RESPONSE"
  | "TRAVELLER_SUPPORT_TICKET_RESOLVED"
  // ——— H. Wishlist, Offers & Administration (7 additional) ———
  | "TRAVELLER_WISHLIST_PRICE_DROP"
  | "TRAVELLER_WISHLIST_AVAILABILITY"
  | "TRAVELLER_SAVED_DEAL_EXPIRING"
  | "TRAVELLER_EXCLUSIVE_OFFERS"
  | "TRAVELLER_TERMS_POLICY_UPDATED"
  | "TRAVELLER_MAINTENANCE_ANNOUNCEMENT"
  | "TRAVELLER_IMPORTANT_ANNOUNCEMENT";

export const TRAVELLER_NOTIFICATION_CATEGORY_METADATA: Record<
  TravellerNotificationCategory,
  { label: string; expected: number; expectedPreserved: number }
> = {
  ACCOUNT_SECURITY: { label: "Account and Security", expected: 10, expectedPreserved: 0 },
  BOOKING_RESERVATION: { label: "Booking and Reservation", expected: 10, expectedPreserved: 3 },
  PAYMENTS_INVOICES: { label: "Payments and Invoices", expected: 9, expectedPreserved: 1 },
  CANCELLATION_REFUND: { label: "Cancellation and Refund", expected: 6, expectedPreserved: 1 },
  CHECKIN_STAY_CHECKOUT: { label: "Check-In, Stay and Checkout", expected: 8, expectedPreserved: 4 },
  REVIEWS_FEEDBACK: { label: "Reviews and Feedback", expected: 5, expectedPreserved: 1 },
  ENQUIRIES_SUPPORT: { label: "Enquiries and Customer Support", expected: 10, expectedPreserved: 0 },
  WISHLIST_ADMINISTRATION: { label: "Wishlist, Offers and Administration", expected: 7, expectedPreserved: 0 },
};

/** Total approved traveller notification types (spec §33). */
export const TRAVELLER_NOTIFICATION_TOTAL_EXPECTED = 65;

/** Approved traveller sender identity (spec §2, §17). */
export const TRAVELLER_NOTIFICATION_SENDER_NAME = "Yatra Expertz";
export const TRAVELLER_NOTIFICATION_SENDER_EMAIL = "noreply@yatraexpertz.com";

/** Approved support mailbox used as Reply-To where appropriate. */
export const TRAVELLER_NOTIFICATION_SUPPORT_EMAIL = "support@yatraexpertz.com";
