/**
 * Traveller Email Notification System — per-event content builders.
 *
 * Produces a plain, structured content model for every one of the 65 approved
 * notification types. The renderer is responsible for HTML escaping and layout
 * so no dynamic value can inject markup. Where the spec defines an approved
 * email body (§19 login, §20 advance payment, §21 refund, §22 flight enquiry,
 * §23 wishlist price drop) the field set matches that approved content.
 */
import { formatInr, formatIst as formatIstRaw } from "../escaping";

/** Narrowing wrapper so untyped payload values can be safely formatted. */
function fmtIst(
  value: unknown,
  options: { withTime?: boolean } = { withTime: true }
): string {
  if (value instanceof Date || typeof value === "string" || typeof value === "number") {
    return formatIstRaw(value, options);
  }
  return "";
}

export interface EmailContentRow {
  label: string;
  value: string | null | undefined;
}

export interface EmailContent {
  heading: string;
  intro: string;
  rows: EmailContentRow[];
  notice?: string;
  actionButton?: { text: string; url: string };
  footerNote?: string;
}

function firstNonEmpty(...values: unknown[]): string {
  for (const value of values) {
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      return String(value);
    }
  }
  return "";
}

/** Builds a booking view URL from the portal base if available. */
function bookingUrl(p: Record<string, unknown>): string {
  const base = firstNonEmpty(p.portalUrl, "https://www.yatraexpertz.com");
  const id = firstNonEmpty(p.bookingId);
  return id ? `${base}/booking?bookingId=${id}` : `${base}/booking`;
}

export function buildTravellerEmailContent(
  eventType: string,
  payload: Record<string, unknown>
): EmailContent {
  const p = payload;
  const name = firstNonEmpty(p.travellerName, p.customerName, p.guestName, "Traveller");
  const bookingRef = firstNonEmpty(p.bookingReference);
  const property = firstNonEmpty(p.propertyName);
  const dashboardUrl = firstNonEmpty(p.dashboardUrl, "https://www.yatraexpertz.com/traveller");

  switch (eventType) {
    // ---------------------------------------------------------------
    // Preserved 10 — covered by the existing notification system, re-rendered
    // here so this module is self-sufficient (spec §6).
    // ---------------------------------------------------------------
    case "TRAVELLER_BOOKING_CONFIRMATION":
      return {
        heading: "Your Booking Has Been Confirmed",
        intro: `Dear ${name}, thank you for booking with Yatra Expertz. Your reservation has been confirmed successfully.`,
        rows: bookingRows(p),
        notice: "Please carry a valid photo ID at the time of check-in.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_BOOKING_VOUCHER":
      return {
        heading: "Your Booking Voucher Is Ready",
        intro: `Dear ${name}, your booking voucher is now available and is attached to this email.`,
        rows: bookingRows(p),
        notice: "Please present this voucher at the property at the time of check-in.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_CHECKIN_REMINDER_48H":
    case "TRAVELLER_CHECKIN_REMINDER_24H":
    case "TRAVELLER_CHECKIN_REMINDER_2H": {
      const label =
        eventType === "TRAVELLER_CHECKIN_REMINDER_48H"
          ? "48 hours"
          : eventType === "TRAVELLER_CHECKIN_REMINDER_24H"
            ? "24 hours"
            : "2 hours";
      return {
        heading: `Your Stay Begins in ${label}`,
        intro: `Dear ${name}, this is a friendly reminder that your stay at ${property || "your booked property"} begins in ${label}.`,
        rows: bookingRows(p),
        notice: "Please carry a valid photo ID and your booking voucher for a smooth check-in.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };
    }

    case "TRAVELLER_BOOKING_CANCELLED":
      return {
        heading: "Your Booking Has Been Cancelled",
        intro: `Dear ${name}, your booking at ${property || "your booked property"} has been cancelled. The confirmed cancellation details are shown below.`,
        rows: [
          ...bookingRows(p),
          { label: "Cancellation Date", value: fmtIst(p.cancellationDate, { withTime: false }) },
          { label: "Cancellation Status", value: "Confirmed" },
          {
            label: "Applicable Cancellation Charges",
            value: p.cancellationCharges !== undefined ? formatInr(p.cancellationCharges) : "",
          },
          {
            label: "Refund Amount",
            value: p.refundAmount !== undefined ? formatInr(p.refundAmount) : "",
          },
          { label: "Refund Status", value: firstNonEmpty(p.refundStatus) },
        ],
        notice: "Any refund, where applicable, is processed separately through the existing policy. If you have any questions, please contact our support team.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_BOOKING_RESCHEDULED":
      return {
        heading: "Your Booking Has Been Rescheduled",
        intro: `Dear ${name}, your booking has been rescheduled. Your updated details are shown below.`,
        rows: [
          ...bookingRows(p),
          { label: "Previous Check-In", value: firstNonEmpty(p.previousCheckinDate) },
          { label: "Previous Check-Out", value: firstNonEmpty(p.previousCheckoutDate) },
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_CHECKOUT_THANK_YOU":
      return {
        heading: "Thank You for Staying with Yatra Expertz",
        intro: `Dear ${name}, thank you for staying with ${property || "Yatra Expertz"}. We hope you had a memorable experience.`,
        rows: [
          ...bookingRows(p),
          { label: "Stay Status", value: firstNonEmpty(p.stayCompletionStatus) },
          { label: "Final Invoice", value: firstNonEmpty(p.invoiceAvailability) },
        ],
        notice: "We would love to hear about your stay. You can share your review from your traveller dashboard.",
        actionButton: {
          text: "View Booking History",
          url: firstNonEmpty(p.bookingHistoryUrl, dashboardUrl),
        },
      };

    case "TRAVELLER_FINAL_INVOICE":
      return {
        heading: "Your Final Invoice Is Available",
        intro: `Dear ${name}, your final invoice for the booking below is now available.`,
        rows: [
          ...bookingRows(p),
          { label: "Invoice Number", value: firstNonEmpty(p.invoiceNumber) },
          ...paymentRows(p),
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_REVIEW_INVITATION":
      return {
        heading: "Share Your Experience with Fellow Travellers",
        intro: `Dear ${name}, we would love to hear about your recent stay. Your review helps other travellers plan better.`,
        rows: [
          { label: "Property", value: property },
          { label: "Booking Reference", value: bookingRef },
        ],
        actionButton: firstNonEmpty(p.reviewUrl)
          ? { text: "Write a Review", url: firstNonEmpty(p.reviewUrl) }
          : { text: "Visit Your Account", url: dashboardUrl },
      };

    // ---------------------------------------------------------------
    // A. Account & Security
    // ---------------------------------------------------------------
    case "TRAVELLER_WELCOME":
      return {
        heading: "Welcome to Yatra Expertz",
        intro: `Dear ${name}, welcome to Yatra Expertz. Your account has been created successfully. We are delighted to help you plan your next unforgettable journey.`,
        rows: [
          { label: "Account Email", value: firstNonEmpty(p.travellerEmail) },
          { label: "Member Since", value: fmtIst(new Date(), { withTime: false }) },
        ],
        notice: "You can explore destinations, save properties to your wishlist and manage your bookings from your traveller dashboard.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_EMAIL_VERIFICATION":
      return {
        heading: "Verify Your Email Address",
        intro: `Dear ${name}, please use the secure link below to verify your Yatra Expertz email address.`,
        rows: [{ label: "Verification Expiry", value: firstNonEmpty(p.expiresAt) }],
        notice: "If you did not request this verification, please ignore this email. Never share this link with anyone.",
        actionButton: firstNonEmpty(p.verifyUrl)
          ? { text: "Verify Email Address", url: firstNonEmpty(p.verifyUrl) }
          : undefined,
      };

    case "TRAVELLER_LOGIN_SUCCESS":
      return {
        heading: "Successful Login to Your Account",
        intro: `Dear ${name}, we are writing to inform you that your Yatra Expertz account has been successfully accessed.`,
        rows: [
          { label: "Login Status", value: "Successful" },
          { label: "Date", value: firstNonEmpty(p.loginDate) || fmtIst(p.loginAt, { withTime: false }) },
          { label: "Time", value: firstNonEmpty(p.loginTimeIst) },
          { label: "Device", value: firstNonEmpty(p.deviceType) },
          { label: "Browser", value: firstNonEmpty(p.browser) },
          { label: "Operating System", value: firstNonEmpty(p.os) },
          { label: "Approximate Location", value: firstNonEmpty(p.location) },
        ],
        notice: "If you performed this login, no further action is required. If you did not perform this login, please secure your account immediately and contact our support team.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_NEW_DEVICE_LOGIN":
      return {
        heading: "New Device Login Detected",
        intro: `Dear ${name}, a login to your Yatra Expertz account was detected from a new device.`,
        rows: [
          { label: "Date", value: fmtIst(p.loginAt, { withTime: false }) },
          { label: "Time", value: firstNonEmpty(p.loginTimeIst) },
          { label: "Device", value: firstNonEmpty(p.deviceType) },
          { label: "Browser", value: firstNonEmpty(p.browser) },
          { label: "Approximate Location", value: firstNonEmpty(p.location) },
        ],
        notice: "If this was not you, please secure your account immediately and contact our support team.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_SUSPICIOUS_LOGIN":
      return {
        heading: "Security Alert — Suspicious Login Activity",
        intro: `Dear ${name}, we detected suspicious authentication activity on your Yatra Expertz account.`,
        rows: [
          { label: "Date", value: fmtIst(p.loginAt, { withTime: false }) },
          { label: "Time", value: firstNonEmpty(p.loginTimeIst) },
          { label: "Reason", value: firstNonEmpty(p.reason) },
        ],
        notice: "For your safety, please reset your password immediately and contact our support team if you do not recognise this activity.",
        actionButton: { text: "Secure Your Account", url: dashboardUrl },
        footerNote: "This is an essential account security notification.",
      };

    case "TRAVELLER_PASSWORD_RESET":
      return {
        heading: "Reset Your Account Password",
        intro: `Dear ${name}, we received a request to reset your Yatra Expertz account password.`,
        rows: [{ label: "Link Expiry", value: firstNonEmpty(p.expiresAt) }],
        notice: "If you did not request a password reset, please ignore this email. Never share this link with anyone.",
        actionButton: firstNonEmpty(p.resetUrl)
          ? { text: "Reset Password", url: firstNonEmpty(p.resetUrl) }
          : undefined,
        footerNote: "This is an essential account security notification.",
      };

    case "TRAVELLER_PASSWORD_CHANGED":
      return {
        heading: "Your Password Has Been Changed",
        intro: `Dear ${name}, your Yatra Expertz account password has been changed successfully.`,
        rows: [
          { label: "Date", value: fmtIst(p.changedAt, { withTime: false }) },
          { label: "Time", value: firstNonEmpty(p.changedTimeIst) },
        ],
        notice: "If you did not make this change, please reset your password immediately and contact our support team.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
        footerNote: "This is an essential account security notification.",
      };

    case "TRAVELLER_EMAIL_CHANGED":
      return {
        heading: "Your Registered Email Address Has Been Updated",
        intro: `Dear ${name}, the registered email address on your Yatra Expertz account has been updated.`,
        rows: [
          { label: "New Email", value: firstNonEmpty(p.newEmail) },
          { label: "Previous Email", value: firstNonEmpty(p.previousEmail) },
          { label: "Date", value: fmtIst(p.changedAt, { withTime: false }) },
        ],
        notice: "If you did not request this change, please contact our support team immediately.",
        footerNote: "This is an essential account security notification.",
      };

    case "TRAVELLER_PROFILE_UPDATED":
      return {
        heading: "Your Profile Has Been Updated",
        intro: `Dear ${name}, important information in your Yatra Expertz profile has been updated.`,
        rows: [
          { label: "What Changed", value: firstNonEmpty(p.changeSummary) },
          { label: "Date", value: fmtIst(p.changedAt, { withTime: false }) },
        ],
        notice: "If you did not make these changes, please contact our support team.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_ACCOUNT_CLOSED":
      return {
        heading: "Your Account Has Been Closed",
        intro: `Dear ${name}, your Yatra Expertz account has been closed as requested.`,
        rows: [
          { label: "Closure Date", value: fmtIst(p.closedAt, { withTime: false }) },
          { label: "Registered Email", value: firstNonEmpty(p.travellerEmail) },
        ],
        notice: "Thank you for being a valued traveller. If you did not request this, please contact our support team immediately.",
        footerNote: "This is an essential account notification.",
      };

    // ---------------------------------------------------------------
    // B. Booking & Reservation
    // ---------------------------------------------------------------
    case "TRAVELLER_BOOKING_PENDING":
      return {
        heading: "Your Booking Is Awaiting Confirmation",
        intro: `Dear ${name}, we have received your reservation. It is currently awaiting confirmation and is not yet confirmed.`,
        rows: bookingRows(p),
        notice: "Please note that your reservation is not confirmed until you receive a booking confirmation email from us.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_BOOKING_MODIFICATION_REQUESTED":
      return {
        heading: "We Have Received Your Modification Request",
        intro: `Dear ${name}, we have received your booking modification request and our team is reviewing it.`,
        rows: [
          ...bookingRows(p),
          { label: "Requested Change", value: firstNonEmpty(p.requestedChange) },
        ],
        notice: "Our team will review your request and update you through the existing process.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_BOOKING_MODIFICATION_REJECTED":
      return {
        heading: "Update Regarding Your Modification Request",
        intro: `Dear ${name}, after review, we are unable to action your booking modification request at this time.`,
        rows: [
          ...bookingRows(p),
          { label: "Reason", value: firstNonEmpty(p.reason) },
        ],
        notice: "If you have any questions, please contact our support team.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_PROPERTY_UNABLE_TO_HONOUR":
      return {
        heading: "Important Update Regarding Your Reservation",
        intro: `Dear ${name}, we are writing with an important update regarding your upcoming reservation.`,
        rows: [
          ...bookingRows(p),
          { label: "Reason", value: firstNonEmpty(p.reason) },
        ],
        notice: "Our team will contact you through the existing workflow to discuss the available options.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_ALTERNATIVE_PROPERTY_OFFERED":
      return {
        heading: "Alternative Accommodation Available",
        intro: `Dear ${name}, we are pleased to offer you an alternative accommodation option for your booking.`,
        rows: [
          { label: "Original Property", value: property },
          { label: "Booking Reference", value: bookingRef },
          { label: "Alternative Property", value: firstNonEmpty(p.alternativePropertyName) },
          { label: "Alternative Location", value: firstNonEmpty(p.alternativePropertyLocation) },
          { label: "Alternative Check-In", value: firstNonEmpty(p.alternativeCheckinDate) },
          { label: "Alternative Check-Out", value: firstNonEmpty(p.alternativeCheckoutDate) },
          { label: "Price Difference", value: firstNonEmpty(p.priceDifference) },
        ],
        notice: "Please accept through the existing workflow. Your booking will only change once you accept through the authorised process.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_ALTERNATIVE_BOOKING_CONFIRMED":
      return {
        heading: "Your Alternative Booking Has Been Confirmed",
        intro: `Dear ${name}, your alternative booking has been confirmed.`,
        rows: bookingRows(p),
        notice: "Thank you for your patience. Your updated booking details are shown above.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_BOOKING_HOLD_EXPIRED":
      return {
        heading: "Your Reservation Hold Has Expired",
        intro: `Dear ${name}, your unconfirmed reservation hold has now expired.`,
        rows: bookingRows(p),
        notice: "If you would still like to proceed, please complete your booking again.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    // ---------------------------------------------------------------
    // C. Payments & Invoices
    // ---------------------------------------------------------------
    case "TRAVELLER_ADVANCE_PAYMENT_RECEIVED":
      return {
        heading: "Your Advance Payment Has Been Received",
        intro: `Dear ${name}, thank you for choosing Yatra Expertz. Your advance payment has been successfully verified for the following booking.`,
        rows: [
          ...bookingRows(p),
          ...paymentRows(p),
        ],
        notice: "Please review your booking details for any remaining payment requirements.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_FULL_PAYMENT_RECEIVED":
      return {
        heading: "Your Booking Has Been Fully Paid",
        intro: `Dear ${name}, your booking has been fully paid. No further balance is due on this reservation.`,
        rows: [...bookingRows(p), ...paymentRows(p)],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_OUTSTANDING_PAYMENT_REMINDER":
      return {
        heading: "Reminder — Outstanding Payment",
        intro: `Dear ${name}, this is a reminder that the remaining balance for your booking is now due.`,
        rows: [
          ...bookingRows(p),
          ...paymentRows(p),
          { label: "Payment Due Date", value: firstNonEmpty(p.dueDate) },
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_REMAINING_PAYMENT_RECEIVED":
      return {
        heading: "Your Remaining Payment Has Been Received",
        intro: `Dear ${name}, your remaining booking payment has been successfully verified.`,
        rows: [...bookingRows(p), ...paymentRows(p)],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_PAYMENT_PENDING":
      return {
        heading: "Your Payment Is Awaiting Verification",
        intro: `Dear ${name}, your booking payment has been initiated and is currently awaiting verification.`,
        rows: [...bookingRows(p), ...paymentRows(p)],
        notice: "We will notify you once the payment has been verified.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_PAYMENT_FAILED":
      return {
        heading: "Your Payment Was Unsuccessful",
        intro: `Dear ${name}, your payment could not be completed. No amount has been charged for this attempt.`,
        rows: [...bookingRows(p), ...paymentRows(p)],
        notice: "You may retry the payment from your booking. If the issue persists, please contact our support team.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_PAYMENT_RECEIPT":
      return {
        heading: "Your Payment Receipt",
        intro: `Dear ${name}, your payment receipt is now available.`,
        rows: [...bookingRows(p), ...paymentRows(p)],
        notice: "Please retain this receipt for your records.",
        actionButton: firstNonEmpty(p.receiptUrl)
          ? { text: "View Receipt", url: firstNonEmpty(p.receiptUrl) }
          : { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_INVOICE_CORRECTED":
      return {
        heading: "Your Updated Booking Invoice Is Available",
        intro: `Dear ${name}, a corrected invoice for your booking is now available.`,
        rows: [
          ...bookingRows(p),
          { label: "Invoice Number", value: firstNonEmpty(p.invoiceNumber) },
          { label: "Correction Reason", value: firstNonEmpty(p.reason) },
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    // ---------------------------------------------------------------
    // D. Cancellation & Refund
    // ---------------------------------------------------------------
    case "TRAVELLER_CANCELLATION_REQUESTED":
      return {
        heading: "Cancellation Request Received",
        intro: `Dear ${name}, we have received your booking cancellation request. Our team will process it through the existing cancellation workflow.`,
        rows: [
          ...bookingRows(p),
          { label: "Requested On", value: fmtIst(p.requestedAt, { withTime: false }) },
          { label: "Applicable Policy", value: firstNonEmpty(p.cancellationPolicy) },
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_CANCELLATION_REJECTED":
      return {
        heading: "Update Regarding Your Cancellation Request",
        intro: `Dear ${name}, after review, your cancellation request could not be approved.`,
        rows: [
          ...bookingRows(p),
          { label: "Reason", value: firstNonEmpty(p.reason) },
        ],
        notice: "If you have any questions, please contact our support team.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_REFUND_INITIATED":
      return {
        heading: "Your Refund Has Been Initiated",
        intro: `Dear ${name}, your booking refund has been initiated. It will be processed through the original payment method.`,
        rows: refundRows(p),
        notice: "The refund timeline depends on your bank or payment provider. We will notify you once it is completed.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_REFUND_COMPLETED":
      return {
        heading: "Your Refund Has Been Successfully Processed",
        intro: `Dear ${name}, your booking refund has been successfully verified and processed.`,
        rows: refundRows(p),
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_REFUND_FAILED_DELAYED":
      return {
        heading: "Important Update Regarding Your Refund",
        intro: `Dear ${name}, there has been a change in the status of your booking refund.`,
        rows: [
          ...refundRows(p),
          { label: "Current Status", value: firstNonEmpty(p.refundStatus, "Pending") },
        ],
        notice: "Our team is following up on this. We will notify you as soon as there is an update.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    // ---------------------------------------------------------------
    // E. Check-In, Stay & Checkout
    // ---------------------------------------------------------------
    case "TRAVELLER_CHECKIN_SUCCESS":
      return {
        heading: "Your Check-In Has Been Completed",
        intro: `Dear ${name}, welcome! Your check-in has been successfully completed. We hope you have a wonderful stay.`,
        rows: [...bookingRows(p), { label: "Check-In Time", value: firstNonEmpty(p.checkinTime) }],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_UPCOMING_CHECKOUT":
      return {
        heading: "Reminder — Upcoming Check-Out",
        intro: `Dear ${name}, this is a reminder that your scheduled checkout is approaching.`,
        rows: [
          ...bookingRows(p),
          { label: "Check-Out Time", value: firstNonEmpty(p.checkoutTime) },
          { label: "Remaining Balance", value: firstNonEmpty(p.outstandingAmountFormatted) },
        ],
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    case "TRAVELLER_STAY_COMPLETED":
      return {
        heading: "Thank You for Completing Your Stay",
        intro: `Dear ${name}, thank you for staying with Yatra Expertz. We hope your experience was memorable.`,
        rows: bookingRows(p),
        notice: "We would love to hear about your stay. You can share your review from your traveller dashboard.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_GUEST_NO_SHOW":
      return {
        heading: "Update Regarding Your Missed Check-In",
        intro: `Dear ${name}, our records indicate that your reservation was marked as a no-show for the scheduled check-in.`,
        rows: bookingRows(p),
        notice: "If you believe this is incorrect, please contact our support team and we will assist you.",
        actionButton: { text: "View My Booking", url: bookingUrl(p) },
      };

    // ---------------------------------------------------------------
    // F. Reviews & Feedback
    // ---------------------------------------------------------------
    case "TRAVELLER_REVIEW_REMINDER":
      return {
        heading: "We Would Love to Hear About Your Stay",
        intro: `Dear ${name}, we noticed you have not yet shared a review for your recent stay. Your feedback helps fellow travellers.`,
        rows: [
          { label: "Property", value: property },
          { label: "Booking Reference", value: bookingRef },
        ],
        actionButton: firstNonEmpty(p.reviewUrl)
          ? { text: "Write a Review", url: firstNonEmpty(p.reviewUrl) }
          : { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_REVIEW_SUBMITTED":
      return {
        heading: "Thank You for Sharing Your Experience",
        intro: `Dear ${name}, thank you for submitting your review. It will be published after moderation.`,
        rows: [
          { label: "Property", value: property },
          { label: "Rating", value: firstNonEmpty(p.rating) },
          { label: "Booking Reference", value: bookingRef },
        ],
        footerNote: "This is a transactional review notification.",
      };

    case "TRAVELLER_REVIEW_PUBLISHED":
      return {
        heading: "Your Review Has Been Published",
        intro: `Dear ${name}, your property review has been approved and is now published.`,
        rows: [
          { label: "Property", value: property },
          { label: "Rating", value: firstNonEmpty(p.rating) },
          { label: "Published On", value: fmtIst(p.publishedAt, { withTime: false }) },
        ],
        actionButton: { text: "View Your Reviews", url: firstNonEmpty(p.reviewUrl, dashboardUrl) },
      };

    case "TRAVELLER_REVIEW_REJECTED":
      return {
        heading: "Update Regarding Your Submitted Review",
        intro: `Dear ${name}, your submitted review could not be published in its current form.`,
        rows: [
          { label: "Property", value: property },
          { label: "Reason", value: firstNonEmpty(p.reason) },
        ],
        notice: "You may update and resubmit your review from your traveller dashboard.",
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    // ---------------------------------------------------------------
    // G. Enquiries & Customer Support
    // ---------------------------------------------------------------
    case "TRAVELLER_CONTACT_ACKNOWLEDGEMENT":
      return {
        heading: "Thank You for Contacting Yatra Expertz",
        intro: `Dear ${name}, thank you for contacting us. Our team has received your message and will respond shortly.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Subject", value: firstNonEmpty(p.subject) },
        ],
        notice: "You may reply to this email or reach us at our support address.",
        footerNote: "This is an enquiry acknowledgement.",
      };

    case "TRAVELLER_PROPERTY_ENQUIRY_RECEIVED":
      return {
        heading: "We Have Received Your Property Enquiry",
        intro: `Dear ${name}, thank you for your property enquiry. Our team will review your requirements and get in touch with you.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Property", value: property },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Requested Check-In", value: firstNonEmpty(p.checkinDate) },
          { label: "Requested Check-Out", value: firstNonEmpty(p.checkoutDate) },
          { label: "Guests", value: firstNonEmpty(p.guestsCount) },
          { label: "Rooms", value: firstNonEmpty(p.roomsCount) },
          { label: "Requirements", value: firstNonEmpty(p.requirements) },
        ],
        notice: "Please note that this is an enquiry and not a confirmed reservation.",
        footerNote: "This is an enquiry acknowledgement.",
      };

    case "TRAVELLER_FLIGHT_ENQUIRY_RECEIVED":
      return {
        heading: "Your Flight Enquiry Has Been Received",
        intro: `Dear ${name}, thank you for submitting your flight enquiry with Yatra Expertz. Our travel team will review your requirements and contact you through the existing enquiry process.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Trip Type", value: firstNonEmpty(p.tripType) },
          { label: "From", value: firstNonEmpty(p.from) },
          { label: "To", value: firstNonEmpty(p.to) },
          { label: "Departure Date", value: firstNonEmpty(p.departureDate) },
          { label: "Return Date", value: firstNonEmpty(p.returnDate) },
          { label: "Travel Class", value: firstNonEmpty(p.travelClass) },
          { label: "Passengers", value: firstNonEmpty(p.passengers) },
        ],
        notice: "Please note that this is an enquiry acknowledgement and not a confirmed flight reservation or ticket.",
        footerNote: "This is an enquiry acknowledgement.",
      };

    case "TRAVELLER_BUS_ENQUIRY_RECEIVED":
      return {
        heading: "Your Bus Enquiry Has Been Received",
        intro: `Dear ${name}, thank you for your bus enquiry. Our team will review your requirements and contact you shortly.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Origin", value: firstNonEmpty(p.origin) },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Travel Date", value: firstNonEmpty(p.travelDate) },
          { label: "Passengers", value: firstNonEmpty(p.passengers) },
          { label: "Bus Preference", value: firstNonEmpty(p.busPreference) },
          { label: "Requirements", value: firstNonEmpty(p.requirements) },
        ],
        notice: "Please note that this is an enquiry acknowledgement and not a confirmed bus booking.",
        footerNote: "This is an enquiry acknowledgement.",
      };

    case "TRAVELLER_PACKAGE_ENQUIRY_RECEIVED":
      return {
        heading: "Your Tour Package Enquiry Has Been Received",
        intro: `Dear ${name}, thank you for your tour package enquiry. Our team will review your requirements and contact you shortly.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Package", value: firstNonEmpty(p.packageName) },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Proposed Travel Dates", value: firstNonEmpty(p.proposedDates) },
          { label: "Travellers", value: firstNonEmpty(p.travellerCount) },
          { label: "Duration", value: firstNonEmpty(p.duration) },
          { label: "Requirements", value: firstNonEmpty(p.requirements) },
        ],
        notice: "Please note that this is an enquiry and not a confirmed booking.",
        footerNote: "This is an enquiry acknowledgement.",
      };

    case "TRAVELLER_TRAVEL_QUOTATION_RECEIVED":
      return {
        heading: "Your Personalized Travel Quotation",
        intro: `Dear ${name}, your personalised travel quotation is now available.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Quotation Number", value: firstNonEmpty(p.quotationNumber) },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Quoted Amount", value: formatInr(p.quotationAmount) },
          { label: "Valid Until", value: firstNonEmpty(p.validUntil) },
        ],
        notice: "This quotation is based on the requirements you submitted and is subject to availability.",
        actionButton: firstNonEmpty(p.quotationUrl)
          ? { text: "View Quotation", url: firstNonEmpty(p.quotationUrl) }
          : undefined,
      };

    case "TRAVELLER_ENQUIRY_CLOSED":
      return {
        heading: "Your Travel Enquiry Has Been Closed",
        intro: `Dear ${name}, your travel enquiry has been closed.`,
        rows: [
          { label: "Reference", value: firstNonEmpty(p.enquiryReference) },
          { label: "Status", value: "Closed" },
        ],
        notice: "If you need further assistance, you are welcome to contact our support team.",
        footerNote: "This is an enquiry status notification.",
      };

    case "TRAVELLER_SUPPORT_TICKET_CREATED":
      return {
        heading: "Your Support Ticket Has Been Created",
        intro: `Dear ${name}, your support ticket has been created successfully. Our team will review it and respond.`,
        rows: [
          { label: "Ticket Number", value: firstNonEmpty(p.ticketNumber) },
          { label: "Subject", value: firstNonEmpty(p.subject) },
          { label: "Category", value: firstNonEmpty(p.category) },
          { label: "Priority", value: firstNonEmpty(p.priority) },
          { label: "Booking Reference", value: bookingRef },
        ],
        actionButton: { text: "Visit Your Account", url: dashboardUrl },
      };

    case "TRAVELLER_SUPPORT_TICKET_RESPONSE":
      return {
        heading: "New Response to Your Support Ticket",
        intro: `Dear ${name}, our support team has responded to your support ticket.`,
        rows: [
          { label: "Ticket Number", value: firstNonEmpty(p.ticketNumber) },
          { label: "Subject", value: firstNonEmpty(p.subject) },
          { label: "Response", value: firstNonEmpty(p.responseSummary) },
        ],
        actionButton: { text: "View Ticket", url: firstNonEmpty(p.ticketUrl, dashboardUrl) },
      };

    case "TRAVELLER_SUPPORT_TICKET_RESOLVED":
      return {
        heading: "Your Support Request Has Been Resolved",
        intro: `Dear ${name}, your support ticket has been marked as resolved.`,
        rows: [
          { label: "Ticket Number", value: firstNonEmpty(p.ticketNumber) },
          { label: "Subject", value: firstNonEmpty(p.subject) },
          { label: "Resolved On", value: fmtIst(p.resolvedAt, { withTime: false }) },
        ],
        notice: "If you need further assistance, you can reopen the ticket or contact our support team.",
        actionButton: { text: "View Ticket", url: firstNonEmpty(p.ticketUrl, dashboardUrl) },
      };

    // ---------------------------------------------------------------
    // H. Wishlist, Offers & Administration
    // ---------------------------------------------------------------
    case "TRAVELLER_WISHLIST_PRICE_DROP":
      return {
        heading: "Price Drop Alert",
        intro: `Dear ${name}, a property saved to your Yatra Expertz wishlist has experienced a price reduction.`,
        rows: [
          { label: "Property", value: property },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Previous Price", value: firstNonEmpty(p.previousPriceFormatted) },
          { label: "Current Price", value: firstNonEmpty(p.currentPriceFormatted) },
          { label: "Applicable Dates", value: firstNonEmpty(p.applicableDates) },
          { label: "Applicable Room", value: firstNonEmpty(p.applicableRoom) },
          { label: "Price Difference", value: firstNonEmpty(p.priceDifferenceFormatted) },
        ],
        notice: "Prices and availability are subject to the existing booking conditions.",
        actionButton: firstNonEmpty(p.propertyUrl)
          ? { text: "View Property", url: firstNonEmpty(p.propertyUrl) }
          : undefined,
        footerNote: "You are receiving this because you opted into wishlist price alerts.",
      };

    case "TRAVELLER_WISHLIST_AVAILABILITY":
      return {
        heading: "Your Saved Property Is Now Available",
        intro: `Dear ${name}, a property on your wishlist is now available for your dates.`,
        rows: [
          { label: "Property", value: property },
          { label: "Destination", value: firstNonEmpty(p.destination) },
          { label: "Available Dates", value: firstNonEmpty(p.applicableDates) },
          { label: "Room", value: firstNonEmpty(p.applicableRoom) },
        ],
        notice: "Availability is subject to the existing booking conditions.",
        actionButton: firstNonEmpty(p.propertyUrl)
          ? { text: "View Property", url: firstNonEmpty(p.propertyUrl) }
          : undefined,
        footerNote: "You are receiving this because you opted into wishlist availability alerts.",
      };

    case "TRAVELLER_SAVED_DEAL_EXPIRING":
      return {
        heading: "An Offer on Your Saved Property Is Ending Soon",
        intro: `Dear ${name}, an offer on a property you saved is approaching its expiry.`,
        rows: [
          { label: "Property", value: property },
          { label: "Offer", value: firstNonEmpty(p.dealTitle) },
          { label: "Offer Expires", value: firstNonEmpty(p.dealExpiry) },
        ],
        notice: "Offer eligibility is subject to the existing deal conditions.",
        actionButton: firstNonEmpty(p.propertyUrl)
          ? { text: "View Property", url: firstNonEmpty(p.propertyUrl) }
          : undefined,
      };

    case "TRAVELLER_EXCLUSIVE_OFFERS":
      return {
        heading: "Discover Exclusive Travel Offers",
        intro: `Dear ${name}, we have exclusive travel offers available for you.`,
        rows: [
          { label: "Offer", value: firstNonEmpty(p.dealTitle) },
          { label: "Valid Until", value: firstNonEmpty(p.validUntil) },
        ],
        notice: "Offer eligibility is subject to the existing deal conditions.",
        actionButton: { text: "View Offers", url: firstNonEmpty(p.dealsUrl, "https://www.yatraexpertz.com/deals") },
        footerNote: "You are receiving this because you opted into promotional communications.",
      };

    case "TRAVELLER_TERMS_POLICY_UPDATED":
      return {
        heading: "Important Update to Our Terms and Policies",
        intro: `Dear ${name}, we have updated our terms and policies. Please review the changes.`,
        rows: [
          { label: "Document", value: firstNonEmpty(p.documentName) },
          { label: "Effective Date", value: firstNonEmpty(p.effectiveDate) },
        ],
        notice: "Continuing to use Yatra Expertz constitutes acceptance of the updated terms.",
        actionButton: { text: "Review Policies", url: firstNonEmpty(p.policyUrl, "https://www.yatraexpertz.com/terms-and-conditions") },
        footerNote: "This is an essential service notification.",
      };

    case "TRAVELLER_MAINTENANCE_ANNOUNCEMENT":
      return {
        heading: "Scheduled Website Maintenance",
        intro: `Dear ${name}, we will be performing scheduled maintenance which may briefly affect our services.`,
        rows: [
          { label: "Scheduled Window", value: firstNonEmpty(p.maintenanceWindow) },
          { label: "Expected Impact", value: firstNonEmpty(p.impact) },
        ],
        notice: "We apologise for any inconvenience and appreciate your patience.",
        footerNote: "This is an essential service announcement.",
      };

    case "TRAVELLER_IMPORTANT_ANNOUNCEMENT":
      return {
        heading: "Important Announcement",
        intro: `Dear ${name}, we have an important announcement to share with you.`,
        rows: [
          { label: "Announcement", value: firstNonEmpty(p.title) },
          { label: "Effective From", value: firstNonEmpty(p.effectiveDate) },
        ],
        notice: firstNonEmpty(p.message) || undefined,
        footerNote: "This is an authorised traveller announcement.",
      };

    default:
      // Unknown event types must never render a misleading email.
      return {
        heading: "Notification from Yatra Expertz",
        intro: `Dear ${name}, you have a new notification from Yatra Expertz.`,
        rows: [],
      };
  }
}

// ---------------------------------------------------------------------
// Shared row builders
// ---------------------------------------------------------------------

export function bookingRows(p: Record<string, unknown>): EmailContentRow[] {
  return [
    { label: "Booking Reference", value: firstNonEmpty(p.bookingReference) },
    { label: "Property", value: firstNonEmpty(p.propertyName) },
    { label: "Destination", value: firstNonEmpty(p.destination) },
    { label: "Check-In", value: firstNonEmpty(p.checkinDate) },
    { label: "Check-Out", value: firstNonEmpty(p.checkoutDate) },
    { label: "Room", value: firstNonEmpty(p.roomCategory) },
    { label: "Guests", value: firstNonEmpty(p.guestsCount) },
    { label: "Booking Status", value: firstNonEmpty(p.bookingStatus) },
    { label: "Payment Status", value: firstNonEmpty(p.paymentStatus) },
  ];
}

export function paymentRows(p: Record<string, unknown>): EmailContentRow[] {
  const total = p.totalAmount;
  const advance = p.advanceAmount;
  const totalPaid = p.totalPaid;
  const outstanding = p.outstandingAmount;
  return [
    { label: "Total Booking Amount", value: total !== undefined ? formatInr(total) : "" },
    { label: "Discount", value: firstNonEmpty(p.discountFormatted) },
    { label: "Taxes & Charges", value: firstNonEmpty(p.taxFormatted) },
    { label: "Advance Received", value: advance !== undefined ? formatInr(advance) : "" },
    { label: "Total Paid", value: totalPaid !== undefined ? formatInr(totalPaid) : "" },
    { label: "Remaining Balance", value: outstanding !== undefined ? formatInr(outstanding) : "" },
    { label: "Payment Method", value: firstNonEmpty(p.paymentMethod) },
    { label: "Payment Status", value: firstNonEmpty(p.paymentStatus) },
    { label: "Payment Reference", value: firstNonEmpty(p.paymentReference) },
    { label: "Transaction Date", value: fmtIst(p.transactionDate, { withTime: false }) },
  ];
}

export function refundRows(p: Record<string, unknown>): EmailContentRow[] {
  const bookingAmount = p.bookingAmount;
  const charges = p.cancellationCharges;
  const refunded = p.refundedAmount;
  return [
    { label: "Booking Reference", value: firstNonEmpty(p.bookingReference) },
    { label: "Property", value: firstNonEmpty(p.propertyName) },
    { label: "Refund Reference", value: firstNonEmpty(p.refundReference) },
    { label: "Booking Amount", value: bookingAmount !== undefined ? formatInr(bookingAmount) : "" },
    { label: "Applicable Cancellation Charges", value: charges !== undefined ? formatInr(charges) : "" },
    { label: "Refunded Amount", value: refunded !== undefined ? formatInr(refunded) : "" },
    { label: "Refund Status", value: firstNonEmpty(p.refundStatus) },
    { label: "Refund Date", value: fmtIst(p.refundDate, { withTime: false }) },
  ];
}
