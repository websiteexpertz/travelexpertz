/* eslint-disable @typescript-eslint/no-explicit-any */
import { ObjectId, type Db } from "mongodb";
import type { ReconciledOwner } from "@/lib/owner-auth";
import {
  computeDealStatus,
  getPropertyRooms,
  isPropertyApprovedAndLive,
  type DealDocument,
} from "./deals";

export interface OwnerPropertySummary {
  _id: string;
  referenceId: string;
  name: string;
  type: "hotel" | "homestay";
  propertyType: string;
  source: "ownerproperties" | "hotels" | "homestays";
  city: string;
  state: string;
  location: string;
  image: string;
  price: number;
  status: string;
  active: boolean;
  isEligibleForPublicDeals: boolean;
  rooms: Array<{
    id: string;
    name: string;
    price: number;
    weekdayPrice?: number;
    weekendPrice?: number;
    availability: number;
  }>;
}

export async function findAllOwnerProperties(
  db: Db,
  owner: ReconciledOwner,
): Promise<OwnerPropertySummary[]> {
  const canonicalIds = owner.canonicalOwnerIds;
  const canonicalIdStrings = canonicalIds.map((id) => String(id));
  const ownerQuery = {
    $or: [
      { ownerId: { $in: canonicalIds } },
      { ownerId: { $in: canonicalIdStrings } },
    ],
  };

  const [ownerProps, ownedHotels, ownedHomestays] = await Promise.all([
    db.collection("ownerproperties").find(ownerQuery).sort({ createdAt: -1 }).toArray(),
    db.collection("hotels").find(ownerQuery).sort({ createdAt: -1 }).toArray(),
    db.collection("homestays").find(ownerQuery).sort({ createdAt: -1 }).toArray(),
  ]);

  const seenIds = new Set<string>();
  const results: OwnerPropertySummary[] = [];

  const mapDoc = (
    p: any,
    source: "ownerproperties" | "hotels" | "homestays",
    fallbackType: "hotel" | "homestay",
  ) => {
    const idStr = String(p._id);
    if (seenIds.has(idStr)) return;
    seenIds.add(idStr);

    const rawType = String(p.type || p.propertyType || fallbackType).toLowerCase();
    const type: "hotel" | "homestay" =
      rawType === "homestay" || rawType === "villa" ? "homestay" : "hotel";

    const rooms = getPropertyRooms(p);
    const startingPrice =
      rooms.length > 0
        ? Math.min(...rooms.map((r) => r.price))
        : Number(p.price || 0);

    const city = String(p.city || "").trim();
    const state = String(p.state || "").trim();
    const location =
      String(p.location || "").trim() ||
      [city, state].filter(Boolean).join(", ") ||
      String(p.address || "").trim();

    const status = String(
      p.status || (source === "ownerproperties" ? "pending" : "approved"),
    ).toLowerCase();
    const active = Boolean(p.active ?? status === "approved");

    results.push({
      _id: idStr,
      referenceId: `YE-PROP-${idStr.slice(-6).toUpperCase()}`,
      name: String(p.name || p.propertyName || p.hotelName || p.title || "Unnamed Property"),
      type,
      propertyType: type === "homestay" ? "Homestay" : "Hotel",
      source,
      city,
      state,
      location,
      image: String(p.image || p.images?.[0] || ""),
      price: startingPrice,
      status,
      active,
      isEligibleForPublicDeals: isPropertyApprovedAndLive(p, source),
      rooms,
    });
  };

  ownerProps.forEach((p) => mapDoc(p, "ownerproperties", "hotel"));
  ownedHotels.forEach((p) => mapDoc(p, "hotels", "hotel"));
  ownedHomestays.forEach((p) => mapDoc(p, "homestays", "homestay"));

  return results;
}

export async function findAuthorizedOwnerPropertyById(
  db: Db,
  owner: ReconciledOwner,
  propertyId: string,
): Promise<{ property: any; source: "ownerproperties" | "hotels" | "homestays"; summary: OwnerPropertySummary } | null> {
  if (!ObjectId.isValid(propertyId)) return null;
  const objId = new ObjectId(propertyId);
  const canonicalIdStrings = new Set(owner.canonicalOwnerIds.map((id) => String(id)));

  const collections: Array<{ name: "ownerproperties" | "hotels" | "homestays"; fallbackType: "hotel" | "homestay" }> = [
    { name: "ownerproperties", fallbackType: "hotel" },
    { name: "hotels", fallbackType: "hotel" },
    { name: "homestays", fallbackType: "homestay" },
  ];

  for (const col of collections) {
    const doc = await db.collection(col.name).findOne({ _id: objId });
    if (!doc) continue;
    if (!doc.ownerId || !canonicalIdStrings.has(String(doc.ownerId))) {
      return null; // Explicitly forbidden / not owned by this owner
    }
    const all = await findAllOwnerProperties(db, owner);
    const summary = all.find((p) => p._id === propertyId);
    if (!summary) return null;
    return { property: doc, source: col.name, summary };
  }

  return null;
}

export function serializeOwnerDeal(deal: DealDocument, property?: OwnerPropertySummary | null) {
  const computedStatus = computeDealStatus(deal);
  return {
    ...deal,
    _id: String(deal._id),
    propertyId: String(deal.propertyId),
    ownerId: String(deal.ownerId),
    computedStatus,
    propertyName: property?.name || "Property",
    propertyLocation: property?.location || "",
    propertyImage: property?.image || "",
    propertyStatus: property?.status || "approved",
    isPropertyEligible: property?.isEligibleForPublicDeals ?? false,
  };
}
