/**
 * Owner Email Notification System — local template preview.
 *
 * Renders every registered notification without any SMTP delivery, so all 82
 * templates can be reviewed locally or in staging.
 */
import { OWNER_NOTIFICATION_REGISTRY } from "./registry";
import { renderOwnerNotificationEmail } from "./templates/renderer";
import type { OwnerNotificationEvent } from "./event-types";

/** Representative, non-factual sample data used only for local previews. */
const SAMPLE_PAYLOAD: Record<string, unknown> = {
  ownerName: "Sample Partner",
  businessName: "Sample Stays",
  propertyName: "Sample Heritage Resort",
  propertyId: "PROP-SAMPLE-001",
  propertyLocation: "Udaipur, Rajasthan",
  roomName: "Deluxe Suite",
  roomCategory: "Deluxe",
  bookingReference: "YE-BK-SAMPLE-001",
  referenceNumber: "YE-REF-SAMPLE-001",
  dealName: "Monsoon Offer",
  dealReference: "YE-DEAL-001",
  reviewReference: "YE-RVW-001",
  complaintReference: "YE-CMP-001",
  ticketReference: "YE-TKT-001",
  paymentReference: "YE-PAY-001",
  settlementReference: "YE-SET-001",
  invoiceNumber: "YE-INV-001",
  statementPeriod: "November 2025",
  bookingDate: "2025-11-01T06:30:00.000Z",
  checkIn: "2025-12-10T06:30:00.000Z",
  checkOut: "2025-12-13T06:30:00.000Z",
  totalNights: 3,
  guests: 2,
  rooms: 1,
  roomCount: 1,
  guestName: "Sample Guest",
  totalAmount: 1500000,
  discountAmount: 150000,
  amountPaid: 500000,
  outstandingAmount: 1000000,
  refundAmount: 250000,
  settlementAmount: 1200000,
  commissionAmount: 180000,
  previousPrice: 5500,
  updatedPrice: 6200,
  paymentStatus: "Paid",
  bookingStatus: "Confirmed",
  status: "Active",
  loginAt: "2025-11-20T04:15:00.000Z",
  dateTime: "2025-11-20T04:15:00.000Z",
  deviceType: "Desktop",
  browser: "Chrome 130",
  operatingSystem: "macOS",
  location: "Mumbai, Maharashtra",
  discountType: "Percentage",
  discountValue: "10%",
  expiryDate: "2025-12-31T18:30:00.000Z",
  availableRooms: 2,
  affectedDates: "10 Dec – 13 Dec 2025",
  reviewRating: 4,
  reviewContent: "Wonderful stay with an attentive host.",
  reviewDate: "2025-11-18T06:30:00.000Z",
  announcementTitle: "New owner payouts dashboard",
  policyName: "Cancellation Policy",
  documentName: "GST Certificate",
  requiredAction: "Upload an updated document",
  reason: "Document expiring",
  notes: "No action is required if this was you.",
};

export interface NotificationPreview {
  eventType: string;
  category: string;
  enabled: boolean;
  subject: string;
  html: string;
  text: string;
}

export function previewNotification(
  eventType: OwnerNotificationEvent
): NotificationPreview {
  const definition = OWNER_NOTIFICATION_REGISTRY[eventType];
  const rendered = renderOwnerNotificationEmail(eventType, {
    ...SAMPLE_PAYLOAD,
    eventType,
    eventId: "preview",
  });
  return {
    eventType,
    category: definition.category,
    enabled: definition.enabled,
    subject: rendered.subject,
    html: rendered.html,
    text: rendered.text,
  };
}

export function previewAllNotifications(): NotificationPreview[] {
  return (Object.keys(OWNER_NOTIFICATION_REGISTRY) as OwnerNotificationEvent[]).map(
    previewNotification
  );
}
