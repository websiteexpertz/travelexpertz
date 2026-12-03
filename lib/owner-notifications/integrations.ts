/**
 * Owner Email Notification System — domain integration helpers.
 *
 * Thin, strongly-typed wrappers around `recordOwnerEventSafely` so that existing
 * route handlers can emit the correct owner notification with a single call.
 * Every helper is fire-safe: it never throws into the caller's business flow.
 *
 * Only notifications with a genuine supporting trigger are emitted here. Events
 * whose underlying feature does not yet exist remain registered but blocked
 * (see registry `requiredDependencies`).
 */
import { recordOwnerEventSafely } from "./notification-service";
import {
  cancelBookingReminders,
  cancelDealReminders,
  scheduleBookingReminders,
} from "./scheduler";
import type { RecordOwnerEventResult } from "./types";

function iso(value: unknown): string | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(value as string);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function accountPayload(owner: { ownerName?: string; businessName?: string }) {
  return {
    ownerName: owner.ownerName,
    businessName: owner.businessName,
  };
}

// ---------------------------------------------------------------- Account

export async function emitOwnerWelcome(owner: {
  ownerId: string;
  ownerName?: string;
  businessName?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "OWNER_WELCOME",
    eventId: owner.ownerId,
    ownerId: owner.ownerId,
    payload: accountPayload(owner),
  });
}

export async function emitOwnerPasswordChanged(
  ownerId: string,
  email: string
): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "OWNER_PASSWORD_CHANGED",
    eventId: `${ownerId}:${Date.now()}`,
    ownerId,
    payload: { dateTime: new Date().toISOString(), accountEmail: email },
  });
}

export async function emitOwnerProfileUpdated(
  ownerId: string,
  changedFields: string[]
): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "OWNER_PROFILE_UPDATED",
    eventId: `${ownerId}:${Date.now()}`,
    ownerId,
    payload: {
      dateTime: new Date().toISOString(),
      notes: `Updated: ${changedFields.join(", ")}`,
      madeBy: "Owner",
    },
  });
}

export async function emitOwnerBankDetailsChanged(
  ownerId: string,
  bank: { bankName?: string; maskedAccountNumber?: string }
): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "OWNER_BANK_DETAILS_CHANGED",
    eventId: `${ownerId}:${Date.now()}`,
    ownerId,
    payload: {
      bankName: bank.bankName,
      maskedAccountNumber: bank.maskedAccountNumber,
      dateTime: new Date().toISOString(),
    },
  });
}

export async function emitOwnerAccountStatusChange(
  ownerId: string,
  status: "suspended" | "reactivated",
  reason?: string
): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: status === "suspended" ? "OWNER_ACCOUNT_SUSPENDED" : "OWNER_ACCOUNT_REACTIVATED",
    eventId: `${ownerId}:${status}:${Date.now()}`,
    ownerId,
    payload: { dateTime: new Date().toISOString(), reason, status },
  });
}

// ---------------------------------------------------------------- Property

export async function emitPropertySubmitted(owner: {
  ownerId: string;
  propertyId: string;
  propertyName?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "PROPERTY_SUBMITTED",
    eventId: owner.propertyId,
    ownerId: owner.ownerId,
    propertyId: owner.propertyId,
    payload: { propertyName: owner.propertyName, status: "Submitted for review" },
  });
}

export async function emitPropertyApproved(owner: {
  ownerId: string;
  propertyId: string;
  propertyName?: string;
  transitionId?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "PROPERTY_APPROVED",
    eventId: `${owner.propertyId}:approved:${owner.transitionId || Date.now()}`,
    ownerId: owner.ownerId,
    propertyId: owner.propertyId,
    payload: { propertyName: owner.propertyName, status: "Approved" },
  });
}

export async function emitPropertyRejected(owner: {
  ownerId: string;
  propertyId: string;
  propertyName?: string;
  reason?: string;
  transitionId?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "PROPERTY_REJECTED",
    eventId: `${owner.propertyId}:rejected:${owner.transitionId || Date.now()}`,
    ownerId: owner.ownerId,
    propertyId: owner.propertyId,
    payload: {
      propertyName: owner.propertyName,
      status: "Rejected",
      reason: owner.reason,
    },
  });
}

export async function emitPropertyUpdated(owner: {
  ownerId: string;
  propertyId: string;
  propertyName?: string;
  changedFields: string[];
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "PROPERTY_UPDATED",
    eventId: `${owner.propertyId}:updated:${Date.now()}`,
    ownerId: owner.ownerId,
    propertyId: owner.propertyId,
    payload: {
      propertyName: owner.propertyName,
      notes: `Updated: ${owner.changedFields.join(", ")}`,
    },
  });
}

// ---------------------------------------------------------------- Booking

export interface BookingNotificationContext {
  ownerId: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  checkin?: unknown;
  checkout?: unknown;
  totalNights?: number;
  guests?: number;
  rooms?: number;
  guestName?: string;
  totalAmount?: number;
  amountPaid?: number;
  outstandingAmount?: number;
  paymentStatus?: string;
  bookingStatus?: string;
}

function bookingPayload(booking: BookingNotificationContext) {
  return {
    propertyName: booking.propertyName,
    bookingReference: booking.bookingReference,
    bookingDate: new Date().toISOString(),
    checkIn: iso(booking.checkin),
    checkOut: iso(booking.checkout),
    totalNights: booking.totalNights,
    guests: booking.guests,
    rooms: booking.rooms,
    guestName: booking.guestName,
    totalAmount: booking.totalAmount,
    amountPaid: booking.amountPaid,
    outstandingAmount: booking.outstandingAmount,
    paymentStatus: booking.paymentStatus,
    bookingStatus: booking.bookingStatus,
  };
}

export async function emitBookingReceived(
  booking: BookingNotificationContext
): Promise<RecordOwnerEventResult> {
  const result = await recordOwnerEventSafely({
    eventType: "BOOKING_RECEIVED",
    eventId: booking.bookingId,
    ownerId: booking.ownerId,
    propertyId: booking.propertyId ?? null,
    bookingId: booking.bookingId,
    payload: bookingPayload(booking),
  });

  // Persist arrival/departure reminders (only when delivery is enabled the
  // reminders become deliverable; otherwise they are recorded as SCHEDULED).
  if (booking.checkin || booking.checkout) {
    await scheduleBookingReminders({
      ownerId: booking.ownerId,
      bookingId: booking.bookingId,
      propertyId: booking.propertyId ?? null,
      checkin: booking.checkin,
      checkout: booking.checkout,
      payload: bookingPayload(booking),
    });
  }

  return result;
}

export async function emitBookingModified(
  booking: BookingNotificationContext,
  changeSummary?: string
): Promise<RecordOwnerEventResult> {
  const result = await recordOwnerEventSafely({
    eventType: "BOOKING_MODIFIED",
    eventId: `${booking.bookingId}:modified:${Date.now()}`,
    ownerId: booking.ownerId,
    propertyId: booking.propertyId ?? null,
    bookingId: booking.bookingId,
    payload: { ...bookingPayload(booking), notes: changeSummary },
  });

  // Reschedule reminders to the updated dates.
  if (booking.checkin || booking.checkout) {
    await cancelBookingReminders(booking.bookingId, "Booking rescheduled");
    await scheduleBookingReminders({
      ownerId: booking.ownerId,
      bookingId: booking.bookingId,
      propertyId: booking.propertyId ?? null,
      checkin: booking.checkin,
      checkout: booking.checkout,
      payload: bookingPayload(booking),
    });
  }

  return result;
}

export async function emitBookingCancelled(
  booking: BookingNotificationContext,
  reason?: string,
  chargeAmount?: number
): Promise<RecordOwnerEventResult> {
  // Cancel obsolete arrival/departure reminders first.
  await cancelBookingReminders(booking.bookingId, "Booking cancelled");

  return recordOwnerEventSafely({
    eventType: "BOOKING_CANCELLED",
    eventId: `${booking.bookingId}:cancelled`,
    ownerId: booking.ownerId,
    propertyId: booking.propertyId ?? null,
    bookingId: booking.bookingId,
    payload: {
      ...bookingPayload(booking),
      reason,
      chargeAmount,
    },
  });
}

export async function emitBookingCompleted(
  booking: BookingNotificationContext
): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "BOOKING_COMPLETED",
    eventId: `${booking.bookingId}:completed`,
    ownerId: booking.ownerId,
    propertyId: booking.propertyId ?? null,
    bookingId: booking.bookingId,
    payload: bookingPayload(booking),
  });
}

export async function emitBookingInquiry(input: {
  ownerId: string;
  inquiryId: string;
  propertyId?: string | null;
  propertyName?: string;
  guestName?: string;
  notes?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "BOOKING_PROPERTY_INQUIRY",
    eventId: input.inquiryId,
    ownerId: input.ownerId,
    propertyId: input.propertyId ?? null,
    inquiryId: input.inquiryId,
    payload: {
      propertyName: input.propertyName,
      guestName: input.guestName,
      dateTime: new Date().toISOString(),
      notes: input.notes,
    },
  });
}

// ---------------------------------------------------------------- Payment

export async function emitPaymentConfirmed(input: {
  ownerId: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  paymentId: string;
  amountPaid?: number;
  totalAmount?: number;
  outstandingAmount?: number;
  paymentStatus?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "PAYMENT_CONFIRMED",
    eventId: `${input.bookingId}:payment:${input.paymentId}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId ?? null,
    bookingId: input.bookingId,
    paymentId: input.paymentId,
    payload: {
      propertyName: input.propertyName,
      bookingReference: input.bookingReference,
      paymentReference: input.paymentId,
      amountPaid: input.amountPaid,
      totalAmount: input.totalAmount,
      outstandingAmount: input.outstandingAmount,
      paymentStatus: input.paymentStatus,
      dateTime: new Date().toISOString(),
    },
  });
}

export async function emitBookingAdvanceReceived(input: {
  ownerId: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  amountPaid?: number;
  totalAmount?: number;
  outstandingAmount?: number;
  paymentId: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "BOOKING_ADVANCE_RECEIVED",
    eventId: `${input.bookingId}:advance:${input.paymentId}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId ?? null,
    bookingId: input.bookingId,
    paymentId: input.paymentId,
    payload: {
      propertyName: input.propertyName,
      bookingReference: input.bookingReference,
      paymentReference: input.paymentId,
      amountPaid: input.amountPaid,
      totalAmount: input.totalAmount,
      outstandingAmount: input.outstandingAmount,
      paymentStatus: "Partially Paid",
      dateTime: new Date().toISOString(),
    },
  });
}

export async function emitBookingFullPaymentReceived(input: {
  ownerId: string;
  bookingId: string;
  propertyId?: string | null;
  propertyName?: string;
  bookingReference?: string;
  amountPaid?: number;
  totalAmount?: number;
  paymentId: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "BOOKING_FULL_PAYMENT_RECEIVED",
    eventId: `${input.bookingId}:full-payment:${input.paymentId}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId ?? null,
    bookingId: input.bookingId,
    paymentId: input.paymentId,
    payload: {
      propertyName: input.propertyName,
      bookingReference: input.bookingReference,
      paymentReference: input.paymentId,
      amountPaid: input.amountPaid,
      totalAmount: input.totalAmount,
      outstandingAmount: 0,
      paymentStatus: "Paid",
      dateTime: new Date().toISOString(),
    },
  });
}

// ---------------------------------------------------------------- Deals

export async function emitDealCreated(input: {
  ownerId: string;
  dealId: string;
  propertyId?: string | null;
  dealName?: string;
  discountType?: string;
  discountValue?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "DEAL_CREATED",
    eventId: input.dealId,
    ownerId: input.ownerId,
    dealId: input.dealId,
    propertyId: input.propertyId ?? null,
    payload: {
      dealName: input.dealName,
      dealReference: input.dealId,
      discountType: input.discountType,
      discountValue: input.discountValue,
      status: "Created",
    },
  });
}

export async function emitDealPublished(input: {
  ownerId: string;
  dealId: string;
  propertyId?: string | null;
  dealName?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "DEAL_PUBLISHED",
    eventId: `${input.dealId}:published:${Date.now()}`,
    ownerId: input.ownerId,
    dealId: input.dealId,
    propertyId: input.propertyId ?? null,
    payload: { dealName: input.dealName, dealReference: input.dealId, status: "Published" },
  });
}

export async function emitDealPaused(input: {
  ownerId: string;
  dealId: string;
  propertyId?: string | null;
  dealName?: string;
  reason?: string;
}): Promise<RecordOwnerEventResult> {
  await cancelDealReminders(input.dealId, "Deal paused");
  return recordOwnerEventSafely({
    eventType: "DEAL_PAUSED",
    eventId: `${input.dealId}:paused:${Date.now()}`,
    ownerId: input.ownerId,
    dealId: input.dealId,
    propertyId: input.propertyId ?? null,
    payload: { dealName: input.dealName, dealReference: input.dealId, reason: input.reason, status: "Paused" },
  });
}

export async function emitDealActivated(input: {
  ownerId: string;
  dealId: string;
  propertyId?: string | null;
  dealName?: string;
}): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "DEAL_ACTIVATED",
    eventId: `${input.dealId}:activated:${Date.now()}`,
    ownerId: input.ownerId,
    dealId: input.dealId,
    propertyId: input.propertyId ?? null,
    payload: { dealName: input.dealName, dealReference: input.dealId, status: "Activated" },
  });
}

// ---------------------------------------------------------------- Rooms

interface RoomChangeInput {
  ownerId: string;
  propertyId: string;
  propertyName?: string;
  roomName?: string;
  roomType?: string;
  price?: number;
  previousPrice?: number;
}

function roomPayload(input: RoomChangeInput, extra: Record<string, unknown> = {}) {
  return {
    propertyName: input.propertyName,
    roomName: input.roomName,
    roomType: input.roomType,
    roomReference: input.propertyId,
    price: input.price,
    previousPrice: input.previousPrice,
    ...extra,
  };
}

export async function emitRoomAdded(input: RoomChangeInput): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "ROOM_ADDED",
    eventId: `${input.propertyId}:room-added:${input.roomName ?? Date.now()}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId,
    payload: roomPayload(input, { status: "Added" }),
  });
}

export async function emitRoomRemoved(input: RoomChangeInput): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "ROOM_REMOVED",
    eventId: `${input.propertyId}:room-removed:${input.roomName ?? Date.now()}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId,
    payload: roomPayload(input, { status: "Removed" }),
  });
}

export async function emitRoomPriceUpdated(input: RoomChangeInput): Promise<RecordOwnerEventResult> {
  return recordOwnerEventSafely({
    eventType: "ROOM_PRICE_UPDATED",
    eventId: `${input.propertyId}:room-price:${input.roomName ?? Date.now()}:${input.price}`,
    ownerId: input.ownerId,
    propertyId: input.propertyId,
    payload: roomPayload(input, { status: "Price Updated" }),
  });
}

// ---------------------------------------------------------------- Reviews

export async function emitReviewReceived(input: {
  ownerId: string;
  reviewId: string;
  propertyId?: string | null;
  propertyName?: string;
  rating?: number;
  reviewContent?: string;
}): Promise<RecordOwnerEventResult> {
  const rating = typeof input.rating === "number" ? input.rating : undefined;
  const basePayload = {
    propertyName: input.propertyName,
    reviewReference: input.reviewId,
    reviewRating: rating,
    reviewContent: input.reviewContent,
    reviewDate: new Date().toISOString(),
  };

  const results: RecordOwnerEventResult[] = [];

  results.push(
    await recordOwnerEventSafely({
      eventType: "REVIEW_RECEIVED",
      eventId: input.reviewId,
      ownerId: input.ownerId,
      propertyId: input.propertyId ?? null,
      reviewId: input.reviewId,
      payload: basePayload,
    })
  );

  if (rating !== undefined && rating >= 4) {
    results.push(
      await recordOwnerEventSafely({
        eventType: "REVIEW_POSITIVE",
        eventId: `${input.reviewId}:positive`,
        ownerId: input.ownerId,
        propertyId: input.propertyId ?? null,
        reviewId: input.reviewId,
        payload: basePayload,
      })
    );
  } else if (rating !== undefined && rating <= 2) {
    results.push(
      await recordOwnerEventSafely({
        eventType: "REVIEW_NEGATIVE",
        eventId: `${input.reviewId}:negative`,
        ownerId: input.ownerId,
        propertyId: input.propertyId ?? null,
        reviewId: input.reviewId,
        payload: basePayload,
      })
    );
  }

  return results[0];
}

// ------------------------------------------------- Composite doc helpers
// These resolve the authoritative owner from the persisted booking/property
// record and emit the full set of genuine events for a committed transition.
// All are fire-safe: failures are logged inside recordOwnerEventSafely.

import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { resolveBookingOwner } from "./recipient-resolver";

function num(value: unknown): number | undefined {
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

export function bookingContextFromDoc(
  booking: Record<string, unknown>,
  ownerId: string
): BookingNotificationContext {
  const total = num(booking.totalAmount ?? booking.totalPrice ?? booking.total_amount);
  const paid = num(booking.amountPaid ?? booking.paidAmount ?? booking.amount_paid);
  const effectivePaid =
    paid ?? ((booking.paymentStatus === "paid" || booking.paymentStatus === "success") && total ? total : 0);
  return {
    ownerId,
    bookingId: String(booking._id || booking.bookingId || booking.id || ""),
    propertyId:
      (booking.propertyId as string) ||
      (booking.hotelId as string) ||
      (booking.homestayId as string) ||
      null,
    propertyName:
      (booking.propertyName as string) ||
      (booking.hotelName as string) ||
      (booking.homestayName as string) ||
      undefined,
    bookingReference:
      (booking.bookingReference as string) ||
      (booking.bookingId as string) ||
      String(booking._id || ""),
    checkin: booking.checkin || booking.checkIn,
    checkout: booking.checkout || booking.checkOut,
    totalNights: num(booking.nights ?? booking.totalNights),
    guests: num(booking.guests ?? booking.guestCount ?? booking.adults),
    rooms: num(booking.rooms ?? booking.roomsCount),
    guestName:
      ((booking.guestDetails as Record<string, unknown> | undefined)?.name as string) ||
      (booking.guestName as string) ||
      (booking.customerName as string) ||
      undefined,
    totalAmount: total,
    amountPaid: effectivePaid,
    outstandingAmount:
      total !== undefined && effectivePaid !== undefined ? Math.max(0, total - effectivePaid) : undefined,
    paymentStatus: booking.paymentStatus as string | undefined,
    bookingStatus: booking.bookingStatus as string | undefined,
  };
}

function paymentIdOf(booking: Record<string, unknown>): string {
  return String(
    booking.paymentId ||
      booking.cashfreePaymentId ||
      booking.gatewayPaymentId ||
      booking.cashfreeOrderId ||
      booking.orderId ||
      booking._id ||
      "unknown"
  );
}

/** Emits BOOKING_RECEIVED + PAYMENT_CONFIRMED + advance/full-payment for a confirmed booking. */
export async function emitBookingConfirmedFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const bookingId = String(booking._id || booking.bookingId || booking.id || "");
  if (!bookingId) return;
  const resolution = await resolveBookingOwner(bookingId);
  if (!resolution.ok || !resolution.recipient) {
    console.warn("[OwnerNotify] booking owner unresolved:", bookingId, resolution.reason);
    return;
  }
  const ownerId = resolution.recipient.ownerId;
  const ctx = bookingContextFromDoc(booking, ownerId);
  const paymentId = paymentIdOf(booking);
  const total = ctx.totalAmount;
  const paid = ctx.amountPaid;
  const fullyPaid =
    total !== undefined && paid !== undefined && paid >= total - 0.01;

  await emitBookingReceived(ctx);
  await emitPaymentConfirmed({
    ownerId,
    bookingId: ctx.bookingId,
    propertyId: ctx.propertyId,
    propertyName: ctx.propertyName,
    bookingReference: ctx.bookingReference,
    paymentId,
    amountPaid: paid,
    totalAmount: total,
    outstandingAmount: ctx.outstandingAmount,
    paymentStatus: ctx.paymentStatus,
  });
  if (fullyPaid) {
    await emitBookingFullPaymentReceived({
      ownerId,
      bookingId: ctx.bookingId,
      propertyId: ctx.propertyId,
      propertyName: ctx.propertyName,
      bookingReference: ctx.bookingReference,
      amountPaid: paid,
      totalAmount: total,
      paymentId,
    });
  } else {
    await emitBookingAdvanceReceived({
      ownerId,
      bookingId: ctx.bookingId,
      propertyId: ctx.propertyId,
      propertyName: ctx.propertyName,
      bookingReference: ctx.bookingReference,
      amountPaid: paid,
      totalAmount: total,
      outstandingAmount: ctx.outstandingAmount,
      paymentId,
    });
  }

  // A confirmed booking that consumed an owner deal produces DEAL_BOOKING_RECEIVED.
  const dealId = booking.dealId || booking.appliedDealId || booking.deal_id;
  if (dealId) {
    await recordOwnerEventSafely({
      eventType: "DEAL_BOOKING_RECEIVED",
      eventId: `${ctx.bookingId}:deal-booking`,
      ownerId,
      propertyId: ctx.propertyId ?? null,
      bookingId: ctx.bookingId,
      dealId: String(dealId),
      payload: {
        ...bookingPayload(ctx),
        dealReference: String(dealId),
        status: "Booking confirmed via deal",
      },
    });
  }
}

/** Emits BOOKING_CANCELLED for a cancelled booking doc. */
export async function emitBookingCancelledFromDoc(
  booking: Record<string, unknown>,
  reason?: string
): Promise<void> {
  const bookingId = String(booking._id || booking.bookingId || booking.id || "");
  if (!bookingId) return;
  const resolution = await resolveBookingOwner(bookingId);
  if (!resolution.ok || !resolution.recipient) return;
  const ctx = bookingContextFromDoc(booking, resolution.recipient.ownerId);
  const charge = num((booking.cancellation as Record<string, unknown> | undefined)?.chargeAmount);
  await emitBookingCancelled(ctx, reason, charge);
}

/** Emits BOOKING_COMPLETED for a checked-out booking doc. */
export async function emitBookingCompletedFromDoc(
  booking: Record<string, unknown>
): Promise<void> {
  const bookingId = String(booking._id || booking.bookingId || booking.id || "");
  if (!bookingId) return;
  const resolution = await resolveBookingOwner(bookingId);
  if (!resolution.ok || !resolution.recipient) return;
  await emitBookingCompleted(bookingContextFromDoc(booking, resolution.recipient.ownerId));
}

/** Fetches a booking doc by id (ObjectId or bookingId string). */
export async function fetchBookingDoc(bookingId: string) {
  const db = await getDb();
  const oid = ObjectId.isValid(bookingId) ? new ObjectId(bookingId) : null;
  return db
    .collection("bookings")
    .findOne(oid ? { $or: [{ _id: oid }, { bookingId }] } : { bookingId });
}

/** Emits BOOKING_MODIFIED for an updated booking doc (reschedules reminders). */
export async function emitBookingModifiedFromDoc(
  booking: Record<string, unknown>,
  changeSummary?: string
): Promise<void> {
  const bookingId = String(booking._id || booking.bookingId || booking.id || "");
  if (!bookingId) return;
  const resolution = await resolveBookingOwner(bookingId);
  if (!resolution.ok || !resolution.recipient) return;
  await emitBookingModified(
    bookingContextFromDoc(booking, resolution.recipient.ownerId),
    changeSummary
  );
}
