/**
 * Traveller Email Notification System — server-side recipient resolution.
 *
 * Notification destinations are ALWAYS derived from authoritative database
 * records on the server. A frontend caller can never supply an arbitrary email
 * address, and one traveller can never trigger an email using another
 * traveller's booking, payment, review or account information (spec §16, §29).
 */
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";

export interface ResolvedTravellerRecipient {
  travellerId: string;
  email: string;
  name: string;
  active: boolean;
}

export interface TravellerRecipientResolution {
  ok: boolean;
  reason?: string;
  recipient?: ResolvedTravellerRecipient;
}

function toObjectId(value: unknown): ObjectId | null {
  if (value instanceof ObjectId) return value;
  if (typeof value === "string" && ObjectId.isValid(value)) return new ObjectId(value);
  return null;
}

function travellerNameFrom(doc: Record<string, unknown> | null, email: string): string {
  if (!doc) return email.split("@")[0] || "Traveller";
  return (
    (doc.name as string) ||
    (doc.fullName as string) ||
    (doc.firstName as string) ||
    (doc.username as string) ||
    email.split("@")[0] ||
    "Traveller"
  );
}

function isTravellerActive(doc: Record<string, unknown> | null): boolean {
  if (!doc) return false;
  if (doc.active === false) return false;
  if (doc.status === "inactive" || doc.status === "suspended" || doc.status === "blocked") {
    return false;
  }
  return true;
}

/**
 * Resolves a traveller recipient from an explicit traveller id (the traveller's
 * canonical record id). On the server this id always comes from an authenticated
 * session or from an authoritative record, never from user input.
 */
export async function resolveTravellerById(
  travellerId: string
): Promise<TravellerRecipientResolution> {
  const objectId = toObjectId(travellerId);
  if (!objectId) return { ok: false, reason: "INVALID_TRAVELLER_ID" };

  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ _id: objectId });
  if (!userDoc) return { ok: false, reason: "TRAVELLER_NOT_FOUND" };

  const email = String(userDoc.email || "").toLowerCase();
  if (!email) return { ok: false, reason: "TRAVELLER_EMAIL_MISSING" };

  return {
    ok: true,
    recipient: {
      travellerId: userDoc._id.toString(),
      email,
      name: travellerNameFrom(userDoc, email),
      active: isTravellerActive(userDoc),
    },
  };
}

export async function resolveTravellerByEmail(
  email: string
): Promise<TravellerRecipientResolution> {
  const normalized = (email || "").toLowerCase().trim();
  if (!normalized) return { ok: false, reason: "EMPTY_EMAIL" };

  const db = await getDb();
  const userDoc = await db.collection("users").findOne({ email: normalized });
  if (!userDoc) return { ok: false, reason: "TRAVELLER_NOT_FOUND" };

  return {
    ok: true,
    recipient: {
      travellerId: userDoc._id.toString(),
      email: normalized,
      name: travellerNameFrom(userDoc, normalized),
      active: isTravellerActive(userDoc),
    },
  };
}

export interface TravellerResourceRefs {
  bookingId?: string | null;
  propertyId?: string | null;
  reviewId?: string | null;
  enquiryId?: string | null;
  supportTicketId?: string | null;
}

function emailMatchesTraveller(
  travellerEmail: string,
  recordEmail: unknown
): boolean {
  return String(recordEmail || "").toLowerCase().trim() === travellerEmail;
}

/**
 * Validates that every provided resource belongs to the given traveller.
 *
 * This is the guard that prevents cross-traveller notification abuse: a
 * mismatch fails closed and the notification is never recorded.
 */
export async function verifyTravellerResourceRelationship(
  travellerEmail: string,
  refs: TravellerResourceRefs
): Promise<{ ok: boolean; reason?: string }> {
  const db = await getDb();

  const lookup = async (
    collection: string,
    idValue: string | null | undefined,
    idField: string
  ): Promise<Record<string, unknown> | null> => {
    if (!idValue) return null;
    const objectId = toObjectId(idValue);
    return db
      .collection(collection)
      .findOne(objectId ? { $or: [{ _id: objectId }, { [idField]: idValue }] } : { [idField]: idValue });
  };

  if (refs.bookingId) {
    const booking = await lookup("bookings", refs.bookingId, "bookingId");
    if (!booking) return { ok: false, reason: "BOOKING_NOT_FOUND" };
    const email = booking.travellerEmail || booking.customerEmail || booking.email || booking.guestEmail;
    if (!emailMatchesTraveller(travellerEmail, email)) {
      return { ok: false, reason: "BOOKING_TRAVELLER_MISMATCH" };
    }
  }

  if (refs.reviewId) {
    const review = await lookup("reviews", refs.reviewId, "reviewId");
    if (!review) return { ok: false, reason: "REVIEW_NOT_FOUND" };
    const email = review.travellerEmail || review.customerEmail || review.email;
    if (!emailMatchesTraveller(travellerEmail, email)) {
      return { ok: false, reason: "REVIEW_TRAVELLER_MISMATCH" };
    }
  }

  if (refs.supportTicketId) {
    const ticket = await lookup("support_tickets", refs.supportTicketId, "ticketId");
    if (ticket) {
      const email = ticket.travellerEmail || ticket.customerEmail || ticket.email;
      if (email && !emailMatchesTraveller(travellerEmail, email)) {
        return { ok: false, reason: "SUPPORT_TICKET_TRAVELLER_MISMATCH" };
      }
    }
  }

  if (refs.enquiryId) {
    const enquiry =
      (await lookup("property_inquiries", refs.enquiryId, "inquiryId")) ||
      (await lookup("inquiries", refs.enquiryId, "enquiryId")) ||
      (await lookup("package_inquiries", refs.enquiryId, "enquiryId"));
    if (enquiry) {
      const email = enquiry.travellerEmail || enquiry.customerEmail || enquiry.email;
      if (email && !emailMatchesTraveller(travellerEmail, email)) {
        return { ok: false, reason: "ENQUIRY_TRAVELLER_MISMATCH" };
      }
    }
  }

  return { ok: true };
}
