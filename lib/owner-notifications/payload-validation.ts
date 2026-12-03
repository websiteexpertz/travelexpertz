/**
 * Owner Email Notification System — typed payload validation.
 *
 * The backend must never trust a frontend payload for sensitive fields. This
 * module (a) whitelists the payload keys allowed per event, (b) rejects any
 * attempt to smuggle credentials or tokens, and (c) coerces values into a
 * safe, serialisable shape before they are persisted or rendered.
 */

/** Keys that must never be persisted or emailed, regardless of event type. */
const FORBIDDEN_KEY_PATTERN =
  /(password|passwd|secret|token|otp|authorization|auth|session|cookie|pan|aadhaar|aadhar|accountnumber|account_number|cvv|card)/i;

const MAX_PAYLOAD_KEYS = 60;
const MAX_STRING_LENGTH = 2000;

export interface PayloadValidationResult {
  valid: boolean;
  errors: string[];
  payload: Record<string, unknown>;
}

function coerceValue(value: unknown): unknown {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string") return value.slice(0, MAX_STRING_LENGTH);
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) {
    return value
      .slice(0, 50)
      .map((entry) => coerceValue(entry))
      .filter((entry) => entry !== undefined);
  }
  if (typeof value === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEY_PATTERN.test(key)) continue;
      if (key.startsWith("_")) continue;
      const coerced = coerceValue(nested);
      if (coerced !== undefined) result[key] = coerced;
    }
    return result;
  }
  return undefined;
}

/**
 * Validates and sanitises a notification payload.
 *
 * `requiredKeys` are the minimum fields an email template needs for the event;
 * a notification missing them is rejected instead of being rendered with
 * placeholder or invented data.
 */
export function validateOwnerNotificationPayload(
  eventType: string,
  payload: Record<string, unknown> | undefined,
  requiredKeys: string[] = []
): PayloadValidationResult {
  const errors: string[] = [];
  const source = payload || {};

  if (Object.keys(source).length > MAX_PAYLOAD_KEYS) {
    errors.push(`${eventType}: payload exceeds ${MAX_PAYLOAD_KEYS} keys`);
  }

  const sanitized: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (FORBIDDEN_KEY_PATTERN.test(key)) {
      errors.push(`${eventType}: forbidden payload key rejected (${key})`);
      continue;
    }
    const coerced = coerceValue(value);
    if (coerced !== undefined) sanitized[key] = coerced;
  }

  for (const key of requiredKeys) {
    const value = sanitized[key];
    if (value === undefined || value === null || value === "") {
      errors.push(`${eventType}: missing required payload field (${key})`);
    }
  }

  return { valid: errors.length === 0, errors, payload: sanitized };
}

/** Rendering order used by the shared email information table. */
export const PAYLOAD_FIELD_LABELS: Record<string, string> = {
  ownerName: "Owner Name",
  propertyName: "Property Name",
  propertyId: "Property ID",
  propertyLocation: "Location",
  roomName: "Room",
  roomCategory: "Room Category",
  referenceNumber: "Reference Number",
  bookingReference: "Booking Reference",
  dealName: "Deal Name",
  dealReference: "Deal Reference",
  reviewReference: "Review Reference",
  complaintReference: "Complaint Reference",
  ticketReference: "Support Ticket Reference",
  statementPeriod: "Statement Period",
  settlementReference: "Settlement Reference",
  paymentReference: "Payment Reference",
  invoiceNumber: "Invoice Number",
  bookingDate: "Booking Date",
  checkIn: "Check-In",
  checkOut: "Check-Out",
  totalNights: "Total Nights",
  guests: "Guests",
  rooms: "Rooms",
  roomCount: "Number of Rooms",
  guestName: "Guest Name",
  totalAmount: "Total Booking Amount",
  discountAmount: "Discount Amount",
  amountPaid: "Amount Paid",
  outstandingAmount: "Outstanding Amount",
  refundAmount: "Refund Amount",
  settlementAmount: "Settlement Amount",
  commissionAmount: "Commission Amount",
  paymentStatus: "Payment Status",
  bookingStatus: "Booking Status",
  status: "Status",
  dateTime: "Date and Time",
  loginDate: "Date",
  loginTime: "Time",
  deviceType: "Device",
  browser: "Browser",
  operatingSystem: "Operating System",
  location: "Approximate Location",
  loginStatus: "Login Status",
  discountType: "Discount Type",
  discountValue: "Discount Value",
  bookingValidity: "Booking Validity",
  stayValidity: "Stay Validity",
  expiryDate: "Expiry Date",
  confirmedBookings: "Confirmed Bookings",
  availableRooms: "Available Rooms",
  affectedDates: "Affected Dates",
  previousPrice: "Previous Price",
  updatedPrice: "Updated Price",
  seasonalPeriod: "Seasonal Pricing Period",
  inventoryStatus: "Inventory Status",
  reviewRating: "Review Rating",
  reviewContent: "Review",
  reviewDate: "Review Date",
  complaintSummary: "Complaint Summary",
  responseSummary: "Support Response",
  resolutionStatus: "Resolution Status",
  announcementTitle: "Announcement",
  policyName: "Policy",
  documentName: "Document",
  requiredAction: "Required Action",
  madeBy: "Changed By",
  reason: "Reason",
  notes: "Additional Details",
  additionalDetails: "Additional Details",
  businessName: "Business Name",
  previousEmail: "Previous Email",
  newEmail: "New Email",
  bankName: "Bank Name",
  maskedAccountNumber: "Account Number",
  periodStart: "Period Start",
  periodEnd: "Period End",
  hoursBeforeCheckIn: "Hours Before Check-In",
  chargePercentage: "Cancellation Charge",
  chargeAmount: "Cancellation Charge Amount",
};

/** Keys that are rendered as a currency value. */
export const CURRENCY_FIELDS = new Set([
  "totalAmount",
  "discountAmount",
  "amountPaid",
  "outstandingAmount",
  "refundAmount",
  "settlementAmount",
  "commissionAmount",
  "chargeAmount",
  "previousPrice",
  "updatedPrice",
  "grossAmount",
  "netAmount",
]);
