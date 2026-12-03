/**
 * Owner Email Notification System — server-side recipient resolution.
 *
 * Notification destinations are ALWAYS derived from authoritative database
 * records on the server. A frontend caller can never supply an arbitrary email
 * address, and one owner can never trigger an email using another owner's
 * property, booking, payment or account information.
 */
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";

export interface ResolvedOwnerRecipient {
  ownerId: string;
  email: string;
  name: string;
  active: boolean;
}

export interface RecipientResolution {
  ok: boolean;
  reason?: string;
  recipient?: ResolvedOwnerRecipient;
}

/** Collections that may hold an owner-owned property. */
const PROPERTY_COLLECTIONS = ["ownerproperties", "hotels", "homestays"] as const;

function toObjectId(value: unknown): ObjectId | null {
  if (value instanceof ObjectId) return value;
  if (typeof value === "string" && ObjectId.isValid(value)) return new ObjectId(value);
  return null;
}

function ownerNameFrom(doc: Record<string, unknown> | null, email: string): string {
  if (!doc) return email.split("@")[0] || "Property Owner";
  return (
    (doc.ownerName as string) ||
    (doc.name as string) ||
    (doc.fullName as string) ||
    (doc.businessName as string) ||
    email.split("@")[0] ||
    "Property Owner"
  );
}

function isOwnerActive(doc: Record<string, unknown> | null): boolean {
  if (!doc) return false;
  if (doc.active === false) return false;
  if (doc.status === "inactive" || doc.status === "suspended") return false;
  return true;
}

/**
 * Resolves an owner recipient from an explicit owner id (the owner's canonical
 * record id). On the server this id always comes from an authenticated session
 * or from an authoritative record, never from user input.
 */
export async function resolveOwnerById(ownerId: string): Promise<RecipientResolution> {
  const objectId = toObjectId(ownerId);
  if (!objectId) return { ok: false, reason: "INVALID_OWNER_ID" };

  const db = await getDb();
  const ownerDoc = await db.collection("propertyowners").findOne({ _id: objectId });
  if (ownerDoc) {
    const email = String(ownerDoc.email || "").toLowerCase();
    if (!email) return { ok: false, reason: "OWNER_EMAIL_MISSING" };
    return {
      ok: true,
      recipient: {
        ownerId: ownerDoc._id.toString(),
        email,
        name: ownerNameFrom(ownerDoc, email),
        active: isOwnerActive(ownerDoc),
      },
    };
  }

  const userDoc = await db.collection("users").findOne({
    _id: objectId,
    role: { $in: ["owner", "property_owner", "manager", "admin"] },
  });
  if (userDoc) {
    const email = String(userDoc.email || "").toLowerCase();
    if (!email) return { ok: false, reason: "OWNER_EMAIL_MISSING" };
    return {
      ok: true,
      recipient: {
        ownerId: userDoc._id.toString(),
        email,
        name: ownerNameFrom(userDoc, email),
        active: isOwnerActive(userDoc),
      },
    };
  }

  return { ok: false, reason: "OWNER_NOT_FOUND" };
}

export async function resolveOwnerByEmail(email: string): Promise<RecipientResolution> {
  const normalized = (email || "").toLowerCase().trim();
  if (!normalized) return { ok: false, reason: "EMPTY_EMAIL" };

  const db = await getDb();
  const ownerDoc = await db.collection("propertyowners").findOne({ email: normalized });
  if (ownerDoc) {
    return {
      ok: true,
      recipient: {
        ownerId: ownerDoc._id.toString(),
        email: normalized,
        name: ownerNameFrom(ownerDoc, normalized),
        active: isOwnerActive(ownerDoc),
      },
    };
  }

  const userDoc = await db.collection("users").findOne({
    email: normalized,
    role: { $in: ["owner", "property_owner", "manager", "admin"] },
  });
  if (userDoc) {
    return {
      ok: true,
      recipient: {
        ownerId: userDoc._id.toString(),
        email: normalized,
        name: ownerNameFrom(userDoc, normalized),
        active: isOwnerActive(userDoc),
      },
    };
  }

  return { ok: false, reason: "OWNER_NOT_FOUND" };
}

/** Finds a property document across the known owner-owned collections. */
export async function findPropertyDocument(
  propertyId: string
): Promise<{ collection: string; doc: Record<string, unknown> } | null> {
  const objectId = toObjectId(propertyId);
  const db = await getDb();
  for (const collection of PROPERTY_COLLECTIONS) {
    const col = db.collection(collection);
    const doc = objectId
      ? await col.findOne({ $or: [{ _id: objectId }, { propertyId }] })
      : await col.findOne({ propertyId });
    if (doc) return { collection, doc: doc as Record<string, unknown> };
  }
  return null;
}

/** Resolves the authoritative owner of a property. */
export async function resolvePropertyOwner(
  propertyId: string
): Promise<RecipientResolution> {
  const property = await findPropertyDocument(propertyId);
  if (!property) return { ok: false, reason: "PROPERTY_NOT_FOUND" };
  const ownerId = property.doc.ownerId;
  if (!ownerId) return { ok: false, reason: "PROPERTY_OWNER_UNLINKED" };
  return resolveOwnerById(String(ownerId));
}

/** Resolves the authoritative owner of a booking (via booking.ownerId). */
export async function resolveBookingOwner(
  bookingId: string
): Promise<RecipientResolution> {
  const objectId = toObjectId(bookingId);
  const db = await getDb();
  const booking = await db
    .collection("bookings")
    .findOne(objectId ? { $or: [{ _id: objectId }, { bookingId }] } : { bookingId });
  if (!booking) return { ok: false, reason: "BOOKING_NOT_FOUND" };

  if (booking.ownerId) {
    const resolved = await resolveOwnerById(String(booking.ownerId));
    if (resolved.ok) return resolved;
  }

  // Fall back to the booking's property association.
  if (booking.propertyId) {
    return resolvePropertyOwner(String(booking.propertyId));
  }
  return { ok: false, reason: "BOOKING_OWNER_UNLINKED" };
}

export async function resolveDealOwner(dealId: string): Promise<RecipientResolution> {
  const objectId = toObjectId(dealId);
  const db = await getDb();
  const deal = await db
    .collection("deals")
    .findOne(objectId ? { $or: [{ _id: objectId }, { dealId }] } : { dealId });
  if (!deal) return { ok: false, reason: "DEAL_NOT_FOUND" };
  if (deal.ownerId) {
    const resolved = await resolveOwnerById(String(deal.ownerId));
    if (resolved.ok) return resolved;
  }
  if (deal.propertyId) {
    return resolvePropertyOwner(String(deal.propertyId));
  }
  return { ok: false, reason: "DEAL_OWNER_UNLINKED" };
}

export async function resolveSettlementOwner(
  settlementId: string
): Promise<RecipientResolution> {
  const objectId = toObjectId(settlementId);
  const db = await getDb();
  const settlement = await db
    .collection("owner_settlements")
    .findOne(objectId ? { $or: [{ _id: objectId }, { settlementId }] } : { settlementId });
  if (!settlement) return { ok: false, reason: "SETTLEMENT_NOT_FOUND" };
  if (settlement.ownerId) {
    return resolveOwnerById(String(settlement.ownerId));
  }
  return { ok: false, reason: "SETTLEMENT_OWNER_UNLINKED" };
}

export async function resolveInquiryOwner(
  inquiryId: string
): Promise<RecipientResolution> {
  const objectId = toObjectId(inquiryId);
  const db = await getDb();
  const inquiry = await db
    .collection("property_inquiries")
    .findOne(objectId ? { $or: [{ _id: objectId }, { inquiryId }] } : { inquiryId });
  if (!inquiry) return { ok: false, reason: "INQUIRY_NOT_FOUND" };
  if (inquiry.ownerId) {
    return resolveOwnerById(String(inquiry.ownerId));
  }
  if (inquiry.propertyId) {
    return resolvePropertyOwner(String(inquiry.propertyId));
  }
  return { ok: false, reason: "INQUIRY_OWNER_UNLINKED" };
}

export interface OwnerResourceRefs {
  propertyId?: string | null;
  bookingId?: string | null;
  dealId?: string | null;
  settlementId?: string | null;
  inquiryId?: string | null;
  reviewId?: string | null;
}

/**
 * Validates that every provided resource belongs to the given owner.
 *
 * This is the guard that prevents cross-owner notification abuse: a mismatch
 * fails closed and the notification is never recorded.
 */
export async function verifyOwnerResourceRelationship(
  ownerId: string,
  refs: OwnerResourceRefs
): Promise<{ ok: boolean; reason?: string }> {
  if (refs.propertyId) {
    const resolution = await resolvePropertyOwner(refs.propertyId);
    if (!resolution.ok) return { ok: false, reason: `PROPERTY_${resolution.reason}` };
    if (resolution.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "PROPERTY_OWNER_MISMATCH" };
    }
  }

  if (refs.bookingId) {
    const resolution = await resolveBookingOwner(refs.bookingId);
    if (!resolution.ok) return { ok: false, reason: `BOOKING_${resolution.reason}` };
    if (resolution.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "BOOKING_OWNER_MISMATCH" };
    }
  }

  if (refs.dealId) {
    const resolution = await resolveDealOwner(refs.dealId);
    if (!resolution.ok) return { ok: false, reason: `DEAL_${resolution.reason}` };
    if (resolution.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "DEAL_OWNER_MISMATCH" };
    }
  }

  if (refs.settlementId) {
    const resolution = await resolveSettlementOwner(refs.settlementId);
    if (!resolution.ok) return { ok: false, reason: `SETTLEMENT_${resolution.reason}` };
    if (resolution.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "SETTLEMENT_OWNER_MISMATCH" };
    }
  }

  if (refs.inquiryId) {
    const resolution = await resolveInquiryOwner(refs.inquiryId);
    if (!resolution.ok) return { ok: false, reason: `INQUIRY_${resolution.reason}` };
    if (resolution.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "INQUIRY_OWNER_MISMATCH" };
    }
  }

  if (refs.reviewId) {
    const objectId = toObjectId(refs.reviewId);
    const db = await getDb();
    const review = await db
      .collection("reviews")
      .findOne(objectId ? { $or: [{ _id: objectId }, { reviewId: refs.reviewId }] } : { reviewId: refs.reviewId });
    if (!review) return { ok: false, reason: "REVIEW_NOT_FOUND" };
    const propertyId = review.propertyId ? String(review.propertyId) : null;
    if (!propertyId) return { ok: false, reason: "REVIEW_PROPERTY_UNLINKED" };
    const property = await resolvePropertyOwner(propertyId);
    if (!property.ok) return { ok: false, reason: `REVIEW_${property.reason}` };
    if (property.recipient!.ownerId !== String(ownerId)) {
      return { ok: false, reason: "REVIEW_OWNER_MISMATCH" };
    }
  }

  return { ok: true };
}
