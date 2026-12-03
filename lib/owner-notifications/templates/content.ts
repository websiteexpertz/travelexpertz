/**
 * Owner Email Notification System — per-event copy (message + instructions).
 *
 * Every registered event has its own professional message. Copy deliberately
 * avoids stating any fact that is not present in the verified payload.
 */
import type { BadgeTone } from "./base";

export interface OwnerEventCopy {
  tone: BadgeTone;
  intro: string;
  instructions?: string;
  actionLabel?: string;
}

const copy = (
  tone: BadgeTone,
  intro: string,
  instructions?: string,
  actionLabel?: string
): OwnerEventCopy => ({ tone, intro, instructions, actionLabel });

export const OWNER_EVENT_COPY: Record<string, OwnerEventCopy> = {
  // ------------------------------------------------------------- A (10)
  OWNER_WELCOME: copy(
    "success",
    "Your Yatra Expertz partner account has been created successfully. You can now list your properties and start receiving bookings.",
    "Complete your property listing to begin receiving bookings.",
    "Go to Owner Dashboard"
  ),
  OWNER_LOGIN_SUCCESS: copy(
    "info",
    "Your Yatra Expertz Owner Account was successfully accessed.",
    "If you performed this login, no further action is required. If you did not, please secure your account immediately and contact our support team."
  ),
  OWNER_NEW_DEVICE_LOGIN: copy(
    "warning",
    "We detected a successful login to your Owner Account from a device we have not recognised before.",
    "If this was you, no action is needed. Otherwise, please change your password immediately and contact support."
  ),
  OWNER_SUSPICIOUS_LOGIN: copy(
    "critical",
    "We detected authentication activity on your Owner Account that our security checks consider suspicious.",
    "Please review the details below and secure your account immediately if you do not recognise this activity."
  ),
  OWNER_PASSWORD_RESET: copy(
    "critical",
    "A password reset was requested for your Yatra Expertz Owner Account.",
    "If you made this request, use the secure reset link sent by our authentication system. Ignore this email if you did not request a reset."
  ),
  OWNER_PASSWORD_CHANGED: copy(
    "critical",
    "The password for your Yatra Expertz Owner Account has been changed successfully.",
    "If you did not make this change, please reset your password immediately and contact our support team."
  ),
  OWNER_EMAIL_CHANGED: copy(
    "critical",
    "The registered email address on your Yatra Expertz Owner Account has been updated.",
    "If you did not authorise this change, please contact our support team immediately.",
    "Review Profile"
  ),
  OWNER_PROFILE_UPDATED: copy(
    "info",
    "Important information on your Yatra Expertz owner profile has been updated.",
    "If you did not make this change, please contact our support team.",
    "Review Profile"
  ),
  OWNER_ACCOUNT_SUSPENDED: copy(
    "critical",
    "Your Yatra Expertz Owner Account has been suspended by our administration team.",
    "Access to your owner dashboard is currently unavailable. Please contact our support team for assistance."
  ),
  OWNER_ACCOUNT_REACTIVATED: copy(
    "success",
    "Your Yatra Expertz Owner Account has been reactivated and full access has been restored.",
    "You may now sign in and continue managing your properties.",
    "Go to Owner Dashboard"
  ),

  // ------------------------------------------------------------- B (12)
  PROPERTY_SUBMITTED: copy(
    "info",
    "Your property has been submitted successfully and is now awaiting review by our team.",
    "You will be notified as soon as the review is completed.",
    "View Properties"
  ),
  PROPERTY_UNDER_REVIEW: copy(
    "info",
    "Your property has entered the review stage with our verification team.",
    "No action is required at this time.",
    "View Properties"
  ),
  PROPERTY_APPROVED: copy(
    "success",
    "Congratulations! Your property has been approved on Yatra Expertz.",
    "You can continue managing availability and pricing from your dashboard.",
    "View Properties"
  ),
  PROPERTY_REJECTED: copy(
    "critical",
    "We are sorry to inform you that your property submission has been rejected.",
    "Please review the reason provided by our team and resubmit with the necessary corrections.",
    "View Properties"
  ),
  PROPERTY_CHANGES_REQUIRED: copy(
    "warning",
    "Our team has reviewed your property and requires some updates before it can proceed.",
    "Please review the instructions provided and update your listing.",
    "Update Property"
  ),
  PROPERTY_PUBLISHED: copy(
    "success",
    "Your property is now live and publicly visible to travellers on Yatra Expertz.",
    "You can now receive bookings for this property.",
    "View Properties"
  ),
  PROPERTY_UNPUBLISHED: copy(
    "warning",
    "Your property has been unpublished and is no longer publicly visible on Yatra Expertz.",
    "If you believe this was unintentional, please contact our support team.",
    "View Properties"
  ),
  PROPERTY_UPDATED: copy(
    "info",
    "Important information on your property has been updated successfully.",
    "Please verify the updated details are correct.",
    "View Properties"
  ),
  PROPERTY_SUSPENDED: copy(
    "critical",
    "Your property has been suspended by our administration team and is no longer publicly available.",
    "Please contact our support team for assistance.",
    "View Properties"
  ),
  PROPERTY_REACTIVATED: copy(
    "success",
    "Your property has been reactivated and is available on Yatra Expertz again.",
    "You may continue managing this property from your dashboard.",
    "View Properties"
  ),
  PROPERTY_INCOMPLETE_REMINDER: copy(
    "warning",
    "Your property listing on Yatra Expertz is still incomplete and cannot go live until it is finished.",
    "Please complete the remaining steps of your listing.",
    "Complete Listing"
  ),
  PROPERTY_VERIFICATION_STATUS: copy(
    "info",
    "The verification status of your property has changed.",
    "Please review the updated verification status on your property.",
    "View Properties"
  ),

  // ------------------------------------------------------------- C (13)
  BOOKING_RECEIVED: copy(
    "success",
    "Great news! Your property has received a new confirmed booking through Yatra Expertz.",
    "Please review the booking details and make the necessary arrangements for your guest's arrival.",
    "View Booking"
  ),
  BOOKING_ADVANCE_RECEIVED: copy(
    "success",
    "An advance payment for your booking has been successfully verified.",
    "The outstanding balance is shown below for your records.",
    "View Booking"
  ),
  BOOKING_FULL_PAYMENT_RECEIVED: copy(
    "success",
    "Your booking is now fully paid and the payment has been successfully verified.",
    "No further payment is due for this booking.",
    "View Booking"
  ),
  BOOKING_MODIFIED: copy(
    "warning",
    "A reservation for your property has been updated.",
    "Please review the updated booking details below.",
    "View Booking"
  ),
  BOOKING_CANCELLED: copy(
    "warning",
    "A reservation for your property has been cancelled.",
    "Please review the cancellation details below.",
    "View Booking"
  ),
  BOOKING_UPCOMING_CHECKIN: copy(
    "info",
    "Your guest is scheduled to arrive at your property tomorrow.",
    "Please ensure the room and property are ready for the guest's arrival.",
    "View Booking"
  ),
  BOOKING_TODAY_CHECKIN: copy(
    "info",
    "Your guest is scheduled to check in at your property today.",
    "Please ensure a smooth check-in for your guest.",
    "View Booking"
  ),
  BOOKING_UPCOMING_CHECKOUT: copy(
    "info",
    "Your guest is scheduled to check out of your property tomorrow.",
    "Please complete the necessary checkout arrangements.",
    "View Booking"
  ),
  BOOKING_TODAY_CHECKOUT: copy(
    "info",
    "Your guest is scheduled to check out of your property today.",
    "Please complete the checkout and settle any outstanding balance as applicable.",
    "View Booking"
  ),
  BOOKING_COMPLETED: copy(
    "success",
    "The guest stay for this booking has been successfully completed.",
    "Thank you for hosting with Yatra Expertz.",
    "View Booking"
  ),
  BOOKING_GUEST_NO_SHOW: copy(
    "warning",
    "This booking has been recorded as a guest no-show.",
    "Please review the booking for the applicable no-show handling.",
    "View Booking"
  ),
  BOOKING_PROPERTY_INQUIRY: copy(
    "info",
    "A traveller has sent a new inquiry for your property.",
    "Please respond to the traveller's inquiry at the earliest.",
    "View Booking"
  ),
  BOOKING_PENDING_ACTION: copy(
    "warning",
    "A reservation for your property requires your attention.",
    "Please review the booking and complete the required action.",
    "View Booking"
  ),

  // ------------------------------------------------------------- D (12)
  PAYMENT_CONFIRMED: copy(
    "success",
    "A booking payment has been successfully verified.",
    "The verified payment details are shown below.",
    "View Revenue"
  ),
  PAYMENT_OUTSTANDING: copy(
    "warning",
    "An outstanding balance is due for a booking at your property.",
    "Please review the booking and follow up as appropriate.",
    "View Booking"
  ),
  PAYMENT_FAILED: copy(
    "warning",
    "A payment associated with your booking has failed.",
    "No action is required from you unless the booking remains unpaid.",
    "View Booking"
  ),
  SETTLEMENT_INITIATED: copy(
    "info",
    "A settlement for your property has been initiated.",
    "The settlement will be completed as per the applicable settlement cycle.",
    "View Revenue"
  ),
  SETTLEMENT_COMPLETED: copy(
    "success",
    "A settlement for your property has been completed successfully.",
    "The verified settlement details are shown below.",
    "View Revenue"
  ),
  SETTLEMENT_FAILED: copy(
    "critical",
    "A settlement for your property could not be completed.",
    "Please contact our support team for assistance.",
    "View Revenue"
  ),
  REFUND_REQUESTED: copy(
    "warning",
    "A refund request has been received for a booking at your property.",
    "Please review the request details below.",
    "View Booking"
  ),
  REFUND_PROCESSED: copy(
    "success",
    "A refund for a booking at your property has been processed successfully.",
    "The refund details are shown below for your records.",
    "View Booking"
  ),
  COMMISSION_STATEMENT: copy(
    "info",
    "Your Yatra Expertz commission statement is now available.",
    "You can review the commission details for the stated period.",
    "View Revenue"
  ),
  MONTHLY_EARNINGS_REPORT: copy(
    "info",
    "Your monthly property earnings summary is now available.",
    "You can review your earnings for the stated period in your dashboard.",
    "View Revenue"
  ),
  OWNER_INVOICE_GENERATED: copy(
    "info",
    "A new invoice related to your owner account has been generated.",
    "The invoice details are shown below.",
    "View Revenue"
  ),
  OWNER_BANK_DETAILS_CHANGED: copy(
    "critical",
    "The banking information on your Yatra Expertz owner account has been updated.",
    "If you did not authorise this change, please contact our support team immediately.",
    "Review Bank Details"
  ),

  // ------------------------------------------------------------- E (9)
  ROOM_LOW_AVAILABILITY: copy(
    "warning",
    "Room availability for your property has dropped to a low level.",
    "Please review your availability calendar and update inventory if required.",
    "View Properties"
  ),
  PROPERTY_SOLD_OUT: copy(
    "warning",
    "Your property is fully sold out for the affected dates.",
    "Please review your availability calendar for the affected dates.",
    "View Properties"
  ),
  AVAILABILITY_CALENDAR_REMINDER: copy(
    "info",
    "This is a periodic reminder to keep your availability calendar up to date.",
    "Updating your calendar helps avoid conflicts with new bookings.",
    "Update Calendar"
  ),
  ROOM_ADDED: copy(
    "success",
    "A new room has been added to your property successfully.",
    "You can manage the room inventory and pricing from your dashboard.",
    "View Properties"
  ),
  ROOM_REMOVED: copy(
    "warning",
    "A room has been removed from your property.",
    "Please confirm the remaining room inventory is correct.",
    "View Properties"
  ),
  ROOM_PRICE_UPDATED: copy(
    "info",
    "Room pricing for your property has been updated.",
    "Please verify the updated pricing is correct.",
    "View Properties"
  ),
  SEASONAL_PRICING_REMINDER: copy(
    "info",
    "A seasonal pricing period you configured is approaching.",
    "Please review your seasonal pricing before the period begins.",
    "View Properties"
  ),
  SEASONAL_PRICING_EXPIRED: copy(
    "info",
    "Your seasonal pricing period has ended and standard pricing now applies.",
    "You can configure a new seasonal pricing period from your dashboard.",
    "View Properties"
  ),
  INVENTORY_CONFLICT: copy(
    "critical",
    "An inventory or availability conflict has been detected for your property.",
    "Please review the affected dates immediately to prevent guest disruption.",
    "View Properties"
  ),

  // ------------------------------------------------------------- F (9)
  DEAL_CREATED: copy(
    "success",
    "Your new property deal has been created successfully.",
    "You can publish the deal when you are ready for travellers to see it.",
    "View Deals"
  ),
  DEAL_PUBLISHED: copy(
    "success",
    "Your property deal has been published and is now visible to travellers.",
    "Travellers can now avail this deal for eligible stays.",
    "View Deals"
  ),
  DEAL_ACTIVATED: copy(
    "success",
    "Your scheduled property deal is now active.",
    "Eligible bookings can now avail this deal.",
    "View Deals"
  ),
  DEAL_EXPIRING_SOON: copy(
    "warning",
    "Your property deal expires in 48 hours.",
    "Please renew or update the deal if you wish to continue offering it.",
    "View Deals"
  ),
  DEAL_EXPIRED: copy(
    "info",
    "Your property deal has expired and is no longer available to travellers.",
    "You can create a new deal from your dashboard.",
    "View Deals"
  ),
  DEAL_PAUSED: copy(
    "warning",
    "Your property deal has been paused.",
    "Travellers cannot avail this deal while it is paused. You can resume it from your dashboard.",
    "View Deals"
  ),
  DEAL_DISABLED_BY_ADMIN: copy(
    "critical",
    "Your property deal has been disabled by our administration team.",
    "Please contact our support team for assistance.",
    "View Deals"
  ),
  DEAL_BOOKING_RECEIVED: copy(
    "success",
    "Great news! You received a confirmed booking through one of your property deals.",
    "Please review the booking details below.",
    "View Booking"
  ),
  DEAL_PERFORMANCE_REPORT: copy(
    "info",
    "Your periodic property deal performance summary is now available.",
    "The summary reflects confirmed bookings associated with your deals.",
    "View Deals"
  ),

  // ------------------------------------------------------------- G (8)
  REVIEW_RECEIVED: copy(
    "info",
    "Your property has received a new guest review.",
    "Please review the guest feedback below.",
    "View Properties"
  ),
  REVIEW_POSITIVE: copy(
    "success",
    "Congratulations! Your property received a positive guest review.",
    "Thank you for consistently delivering a great guest experience.",
    "View Properties"
  ),
  REVIEW_NEGATIVE: copy(
    "warning",
    "Your property received a low-rating guest review.",
    "Please review the guest feedback and take corrective action where possible.",
    "View Properties"
  ),
  REVIEW_UNANSWERED_REMINDER: copy(
    "info",
    "A published guest review for your property is still awaiting a response.",
    "Responding to guest reviews helps build trust with future travellers.",
    "View Properties"
  ),
  GUEST_MESSAGE_RECEIVED: copy(
    "info",
    "You have received a new message from a guest.",
    "Please review and respond to the guest message.",
    "View Booking"
  ),
  CUSTOMER_COMPLAINT_RECEIVED: copy(
    "warning",
    "A new customer complaint concerning your property has been received.",
    "Please review the complaint details and cooperate with our support team.",
    "View Booking"
  ),
  CUSTOMER_COMPLAINT_RESOLVED: copy(
    "success",
    "The customer complaint concerning your property has been resolved.",
    "The resolution details are shown below.",
    "View Booking"
  ),
  OWNER_SUPPORT_TICKET_RESPONSE: copy(
    "info",
    "Our support team has responded to your Yatra Expertz support ticket.",
    "You can review the response and continue the conversation from your dashboard."
  ),

  // ------------------------------------------------------------- H (9)
  ADMIN_ANNOUNCEMENT: copy(
    "info",
    "Please review the following announcement from Yatra Expertz.",
    "This announcement may affect how you manage your properties.",
    "Go to Owner Dashboard"
  ),
  TERMS_UPDATED: copy(
    "info",
    "Our platform terms and conditions have been updated.",
    "Please review the updated terms at your earliest convenience.",
    "Review Terms"
  ),
  POLICY_UPDATED: copy(
    "info",
    "An approved Yatra Expertz policy relevant to your properties has been updated.",
    "Please review the updated policy at your earliest convenience.",
    "Review Policy"
  ),
  MAINTENANCE_ANNOUNCEMENT: copy(
    "warning",
    "Scheduled maintenance has been announced by Yatra Expertz.",
    "Some dashboard features may be briefly unavailable during the maintenance window."
  ),
  PLATFORM_FEATURE_ANNOUNCEMENT: copy(
    "info",
    "New features are now available in your Owner Dashboard.",
    "Explore the latest improvements to help you manage your properties more efficiently.",
    "Explore Dashboard"
  ),
  DOCUMENT_EXPIRY_REMINDER: copy(
    "warning",
    "One of the required documents on your owner account is approaching its expiry date.",
    "Please upload an updated document to keep your account compliant.",
    "Review Documents"
  ),
  OWNER_VERIFICATION_REMINDER: copy(
    "warning",
    "Your Yatra Expertz owner verification is still incomplete.",
    "Please complete the pending verification steps to keep your account fully enabled.",
    "Complete Verification"
  ),
  OWNER_VERIFICATION_APPROVED: copy(
    "success",
    "Your Yatra Expertz owner verification has been approved.",
    "No further action is required.",
    "Review Profile"
  ),
  OWNER_VERIFICATION_REJECTED: copy(
    "warning",
    "Your Yatra Expertz owner verification requires your attention.",
    "Please review the reason provided and resubmit the required information.",
    "Review Profile"
  ),
};

export function getOwnerEventCopy(eventType: string): OwnerEventCopy {
  return (
    OWNER_EVENT_COPY[eventType] || {
      tone: "info",
      intro: "There is an update regarding your Yatra Expertz owner account.",
    }
  );
}
