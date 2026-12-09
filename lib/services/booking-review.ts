import { createHash, randomBytes } from "crypto";
import { ObjectId, type Db } from "mongodb";
import jwt from "jsonwebtoken";
import { verifyAccessToken } from "@/lib/jwt";
import {
  getPublishedCancellationPolicy,
  cancellationPolicySummary,
  type CancellationPolicyDocument,
} from "@/lib/services/cancellation-policy";
import {
  findBestDealForStay,
  releaseDealUsageSlot,
  reserveDealUsageSlot,
  type DealPriceBreakdown,
} from "@/lib/services/deals";
import {
  ACCOMMODATION_TAX_CONFIG_VERSION,
  calculateAccommodationTax,
  mergeTaxBreakdowns,
  roundMoney,
  type TaxBreakdown,
  type TaxComponent,
} from "@/lib/services/accommodation-tax";

export const BOOKING_REVIEW_COOKIE = "booking_review_session";
export const BOOKING_REVIEW_TTL_MS = 30 * 60 * 1000;
export const BOOKING_REVIEW_TERMS_VERSION = "booking-review-v1";

export type StayType = "hotel" | "homestay";
export type PaymentOption = "full" | "commission";

/** A single room category line inside a multi-room-category booking. */
export type RoomItemSelection = {
  roomId: string;
  roomCount: number;
};

/** Itemized accommodation charge for one selected room category. */
export type RoomChargeLine = {
  roomId: string;
  name: string;
  nightlyRate: number;
  roomCount: number;
  nights: number;
  originalAmount: number;
  discountAmount: number;
  amount: number;
  taxBreakdown: TaxBreakdown;
  dealTitle?: string;
};

/** Display-ready description of one selected room category. */
export type RoomQuoteItem = {
  id: string;
  name: string;
  bedType?: string;
  size?: number;
  maxGuests?: number;
  roomView?: string;
  mealPlan?: string;
  amenities: string[];
  images: string[];
  nightlyRate: number;
  roomCount: number;
  isEntireProperty?: boolean;
};

export class BookingReviewError extends Error {
  code: string;
  status: number;
  returnPath?: string;
  currentQuote?: Record<string, unknown>;

  constructor(
    message: string,
    code: string,
    status = 400,
    extras: { returnPath?: string; currentQuote?: Record<string, unknown> } = {},
  ) {
    super(message);
    this.name = "BookingReviewError";
    this.code = code;
    this.status = status;
    this.returnPath = extras.returnPath;
    this.currentQuote = extras.currentQuote;
  }
}

type BookingSelection = {
  propertyType: StayType;
  propertyId: string;
  roomId: string;
  checkIn: string;
  checkOut: string;
  rooms: number;
  guests: number;
  roomItems?: RoomItemSelection[];
};

type QuoteSnapshot = {
  property: {
    id: string;
    type: StayType;
    name: string;
    category?: string;
    starCategory?: number;
    rating?: number;
    reviewCount?: number;
    location?: string;
    address?: string;
    images: string[];
    checkInTime?: string;
    checkOutTime?: string;
    policies: Record<string, string | string[] | null>;
    policyVersion: string;
    requiredPoliciesMissing: string[];
  };
  room: {
    id: string;
    name: string;
    bedType?: string;
    size?: number;
    maxGuests?: number;
    roomView?: string;
    mealPlan?: string;
    amenities: string[];
    images: string[];
    cancellationPolicy?: string;
  };
  selection: BookingSelection & { nights: number };
  pricing: {
    currency: "INR";
    nightlyRate: number;
    roomCount: number;
    nights: number;
    originalAccommodation: number;
    accommodation: number;
    taxes: number;
    taxBreakdown: TaxBreakdown;
    roomCharges: RoomChargeLine[];
    taxConfigVersion: string;
    calculatedAt: string;
    platformFee: number;
    discount: number;
    additionalCharges: number;
    total: number;
    fullPaymentAmount: number;
    advancePaymentAmount: number | null;
    balanceAtProperty: number | null;
    taxRate: number;
    platformRate: number;
  };
  appliedDeal: DealPriceBreakdown | null;
  appliedDeals: Array<DealPriceBreakdown | null>;
  rooms: RoomQuoteItem[];
  policyVersion: string;
  // Centralized, immutable cancellation policy snapshot accepted for this booking.
  cancellationPolicy: {
    policyId: string;
    version: string;
    title: string;
    thresholdHours: number;
    rules: Array<{ thresholdHours: number; chargePercentage: number; label: string }>;
    conditions: string[];
    summary: string;
    effectiveFrom: string;
  };
};

function asText(value: unknown): string {
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return "";
}

function asStringList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(asText).filter(Boolean);
  const item = asText(value);
  return item ? [item] : [];
}

function validPositiveNumber(...values: unknown[]): number | null {
  for (const value of values) {
    if (value === null || value === undefined || value === "") continue;
    const number = Number(value);
    if (Number.isFinite(number) && number > 0) return number;
  }
  return null;
}

function rateOrDefault(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === "") return fallback;
  const rate = Number(value);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
    throw new BookingReviewError(
      "The property pricing configuration is invalid. Please contact support.",
      "INVALID_PROPERTY_PRICING",
      409,
    );
  }
  return rate;
}

function dateOnlyToUtc(value: unknown, field: string): Date {
  const dateText = asText(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateText)) {
    throw new BookingReviewError(`A valid ${field} date is required.`, "INVALID_DATE");
  }
  const date = new Date(`${dateText}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== dateText) {
    throw new BookingReviewError(`A valid ${field} date is required.`, "INVALID_DATE");
  }
  return date;
}

function localDateText(value: unknown): string | null {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const text = asText(value);
  const match = text.match(/^(\d{4}-\d{2}-\d{2})/);
  return match?.[1] || null;
}

function propertyCollectionOrder(type: StayType): string[] {
  return type === "hotel"
    ? ["hotels", "ownerproperties"]
    : ["homestays", "ownerproperties"];
}

function ownerPropertyMatchesType(property: Record<string, unknown>, type: StayType): boolean {
  const label = asText(property.type || property.propertyType).toLowerCase();
  if (type === "hotel") return label === "hotel" || label === "resort";
  return label === "homestay" || label === "villa";
}

async function findProperty(
  db: Db,
  type: StayType,
  id: string,
): Promise<{ property: Record<string, any>; source: string }> {
  if (!ObjectId.isValid(id)) {
    throw new BookingReviewError("The property link is invalid.", "INVALID_PROPERTY_ID", 400);
  }
  const objectId = new ObjectId(id);

  for (const collectionName of propertyCollectionOrder(type)) {
    const collection = db.collection(collectionName);
    const property =
      (await collection.findOne({ _id: objectId })) ||
      (await collection.findOne({ _id: id as any }));
    if (!property) continue;

    if (collectionName === "ownerproperties") {
      if (property.status !== "approved" || !ownerPropertyMatchesType(property, type)) continue;
    }
    if (property.active === false) continue;

    return { property, source: collectionName };
  }
  throw new BookingReviewError(
    "This property is no longer available. Return to the property page and choose another stay.",
    "PROPERTY_UNAVAILABLE",
    404,
  );
}

function readAddress(property: Record<string, any>): string {
  const value = property.address || property.fullAddress || property.location;
  if (typeof value === "string") return value.trim();
  if (value && typeof value === "object") {
    return [
      value.addressLine1,
      value.addressLine2,
      value.street,
      value.city,
      value.state,
      value.pinCode || value.postalCode,
      value.country,
    ]
      .map(asText)
      .filter(Boolean)
      .join(", ");
  }
  return "";
}

function safeImages(...values: unknown[]): string[] {
  const urls = values.flatMap((value) => (Array.isArray(value) ? value : [value]));
  return urls
    .map(asText)
    .filter((value) => /^https?:\/\//i.test(value))
    .slice(0, 8);
}

export function buildBookingReturnPath(selection: BookingSelection): string {
  const params = new URLSearchParams({
    checkIn: selection.checkIn,
    checkOut: selection.checkOut,
    guests: String(selection.guests),
    rooms: String(selection.rooms),
    roomId: selection.roomId,
  });
  const route = selection.propertyType === "hotel" ? "hotels" : "homestays";
  return `/${route}/${encodeURIComponent(selection.propertyId)}?${params.toString()}#rooms`;
}

/**
 * Returns how many units of `requestedRoomId` an existing booking occupies.
 * Multi-room-category bookings store `roomItems`; legacy bookings only have a
 * single `roomId` + `rooms` count.
 */
function bookingUnitsForRoom(
  booking: Record<string, any>,
  requestedRoomId: string,
): number {
  const items = Array.isArray(booking.roomItems) ? booking.roomItems : null;
  if (requestedRoomId === "__property__") {
    if (items && items.length > 0) {
      return items.reduce(
        (sum, item) =>
          sum + (validPositiveNumber(item?.roomCount, item?.rooms, item?.count) || 0),
        0,
      );
    }
    return validPositiveNumber(booking.rooms, booking.roomsCount) || 1;
  }
  if (items && items.length > 0) {
    let units = 0;
    for (const item of items) {
      const id = asText(item?.roomId ?? item?.id);
      const count = validPositiveNumber(item?.roomCount, item?.rooms, item?.count) || 0;
      if (!id || count <= 0) continue;
      if (id === requestedRoomId || id === "__property__") units += count;
    }
    return units;
  }
  const bookingRoomId = asText(booking.roomId);
  if (bookingRoomId !== requestedRoomId && bookingRoomId !== "__property__") return 0;
  return validPositiveNumber(booking.rooms, booking.roomsCount) || 1;
}

async function checkRoomAvailability(
  db: Db,
  property: Record<string, any>,
  propertySource: string,
  selection: BookingSelection,
  room: Record<string, any>,
  capacity: number,
  roomIdForCheck: string,
  unitsForCheck: number,
): Promise<void> {
  const blockedDates = [
    ...(Array.isArray(property.blockedDates) ? property.blockedDates : [property.blockedDates])
      .map(localDateText),
    ...(Array.isArray(room.blockedDates) ? room.blockedDates : [room.blockedDates])
      .map(localDateText),
  ].filter((value): value is string => Boolean(value));
  const requestedDates: string[] = [];
  const checkIn = dateOnlyToUtc(selection.checkIn, "check-in");
  const checkOut = dateOnlyToUtc(selection.checkOut, "check-out");
  for (let current = new Date(checkIn); current < checkOut; current.setUTCDate(current.getUTCDate() + 1)) {
    requestedDates.push(current.toISOString().slice(0, 10));
  }

  if (requestedDates.some((date) => blockedDates.includes(date))) {
    throw new BookingReviewError(
      "The property has blocked one or more selected dates. Choose different dates.",
      "DATES_BLOCKED",
      409,
      { returnPath: buildBookingReturnPath(selection) },
    );
  }

  const propertyId = String(property._id);
  const propertyObjectId = ObjectId.isValid(propertyId) ? new ObjectId(propertyId) : null;
  const propertyFields = selection.propertyType === "hotel"
    ? ["hotelId", "homestayId"]
    : ["homestayId", "hotelId"];
  const filters = propertyFields.flatMap((field) => [
    { [field]: propertyId },
    ...(propertyObjectId ? [{ [field]: propertyObjectId }] : []),
  ]);
  const bookings = await db
    .collection("bookings")
    .find({ $or: filters, bookingStatus: { $in: ["confirmed", "pending", "completed"] } })
    .toArray();

  const now = Date.now();
  const bookedByDate = new Map<string, number>();
  let liveConfirmedUnits = 0;
  for (const booking of bookings) {
    const status = asText(booking.bookingStatus).toLowerCase();
    if (status === "pending") {
      const expiry = booking.paymentExpiresAt ? new Date(booking.paymentExpiresAt).getTime() : NaN;
      const createdAt = booking.createdAt ? new Date(booking.createdAt).getTime() : NaN;
      if (
        (Number.isFinite(expiry) && expiry <= now) ||
        (!Number.isFinite(expiry) && Number.isFinite(createdAt) && now - createdAt > 30 * 60 * 1000)
      ) {
        continue;
      }
    }

    const units = bookingUnitsForRoom(booking, roomIdForCheck);
    if (units <= 0) continue;

    const start = localDateText(booking.checkin || booking.checkIn);
    const end = localDateText(booking.checkout || booking.checkOut);
    if (!start || !end || start >= end) continue;
    if (
      (booking.paymentStatus === "paid" || booking.paymentStatus === "completed") &&
      end >= new Date().toISOString().slice(0, 10)
    ) {
      liveConfirmedUnits += units;
    }
    for (const date of requestedDates) {
      if (start <= date && date < end) {
        bookedByDate.set(date, (bookedByDate.get(date) || 0) + units);
      }
    }
  }

  const effectiveCapacity = capacity + liveConfirmedUnits;
  if (requestedDates.some((date) => (bookedByDate.get(date) || 0) + unitsForCheck > effectiveCapacity)) {
    throw new BookingReviewError(
      "The selected room is no longer available for all of these dates. Choose another room or dates.",
      "ROOM_UNAVAILABLE",
      409,
      { returnPath: buildBookingReturnPath(selection) },
    );
  }
  void propertySource;
}

export async function buildAuthoritativeQuote(
  db: Db,
  rawSelection: Partial<BookingSelection>,
): Promise<QuoteSnapshot> {
  const propertyType = rawSelection.propertyType;
  if (propertyType !== "hotel" && propertyType !== "homestay") {
    throw new BookingReviewError("Choose a valid property type.", "INVALID_PROPERTY_TYPE");
  }
  const propertyId = asText(rawSelection.propertyId);
  const roomId = asText(rawSelection.roomId);
  const hasRoomItems =
    Array.isArray(rawSelection.roomItems) && rawSelection.roomItems.length > 0;
  if (!roomId && !hasRoomItems) {
    throw new BookingReviewError("Select a room before continuing.", "ROOM_REQUIRED");
  }

  const checkIn = asText(rawSelection.checkIn);
  const checkOut = asText(rawSelection.checkOut);
  const start = dateOnlyToUtc(checkIn, "check-in");
  const end = dateOnlyToUtc(checkOut, "check-out");
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  const nights = (end.getTime() - start.getTime()) / 86400000;
  if (start < today || nights < 1 || nights > 90) {
    throw new BookingReviewError(
      "Choose valid future dates for a stay of 1 to 90 nights.",
      "INVALID_STAY_DATES",
    );
  }
  const roomsCount = Number(rawSelection.rooms);
  const guests = Number(rawSelection.guests);
  if (!Number.isInteger(roomsCount) || roomsCount < 1 || roomsCount > 30) {
    throw new BookingReviewError("Select a valid number of rooms.", "INVALID_ROOM_COUNT");
  }
  if (!Number.isInteger(guests) || guests < 1 || guests > 30) {
    throw new BookingReviewError("Select between 1 and 30 guests.", "INVALID_GUEST_COUNT");
  }

  // Normalize requested room items. Multi-room-category bookings pass
  // `roomItems`; legacy single-category bookings fall back to roomId + rooms.
  const mergedCounts = new Map<string, number>();
  const rawItems: RoomItemSelection[] = hasRoomItems
    ? (rawSelection.roomItems as RoomItemSelection[])
    : [{ roomId, roomCount: roomsCount }];
  for (const item of rawItems) {
    const record = item as unknown as Record<string, unknown>;
    const itemRoomId = asText(record.roomId);
    const itemCount = Number(record.roomCount ?? record.rooms ?? record.count);
    if (
      !itemRoomId ||
      !Number.isInteger(itemCount) ||
      itemCount < 1 ||
      itemCount > 10
    ) {
      throw new BookingReviewError(
        "Each selected room category needs a valid room count between 1 and 10.",
        "INVALID_ROOM_COUNT",
      );
    }
    mergedCounts.set(itemRoomId, (mergedCounts.get(itemRoomId) || 0) + itemCount);
  }
  if (mergedCounts.size > 10) {
    throw new BookingReviewError(
      "Select up to 10 room categories per booking.",
      "INVALID_ROOM_COUNT",
    );
  }
  const totalRooms = [...mergedCounts.values()].reduce((sum, count) => sum + count, 0);
  if (totalRooms > 20) {
    throw new BookingReviewError(
      "Select up to 20 rooms per booking.",
      "INVALID_ROOM_COUNT",
    );
  }
  const normalizedRoomItems: RoomItemSelection[] = [...mergedCounts.entries()].map(
    ([itemRoomId, itemCount]) => ({ roomId: itemRoomId, roomCount: itemCount }),
  );
  const effectiveRoomId = roomId || normalizedRoomItems[0].roomId;

  const selection: BookingSelection = {
    propertyType,
    propertyId,
    roomId: effectiveRoomId,
    checkIn,
    checkOut,
    rooms: totalRooms,
    guests,
    roomItems: normalizedRoomItems,
  };
  const { property, source } = await findProperty(db, propertyType, propertyId);
  const propertyRooms = Array.isArray(property.rooms) ? property.rooms : [];

  type ResolvedRoomItem = {
    roomId: string;
    room: Record<string, any>;
    roomCount: number;
    nightlyRate: number;
    capacity: number;
    maxGuests: number;
    isEntireProperty: boolean;
  };
  const resolvedItems: ResolvedRoomItem[] = [];
  for (const item of normalizedRoomItems) {
    const itemRoomId = item.roomId;
    let room: Record<string, any>;
    let isEntireProperty = false;
    if (itemRoomId === "__property__") {
      if (normalizedRoomItems.length > 1 || propertyRooms.length > 0) {
        throw new BookingReviewError(
          normalizedRoomItems.length > 1
            ? "An entire-property booking cannot be combined with individual room categories."
            : "Select one of the listed room categories before continuing.",
          "ROOM_REQUIRED",
          409,
          { returnPath: buildBookingReturnPath(selection) },
        );
      }
      isEntireProperty = true;
      room = {
        id: "__property__",
        type: propertyType === "hotel" ? "Entire property" : "Entire homestay",
        price: property.price,
        availability: property.availability,
        maxGuests: property.maxGuests,
      };
    } else {
      room = propertyRooms.find((candidate: Record<string, any>) =>
        [candidate.id, candidate._id, candidate.roomId].some(
          (candidateId) => candidateId != null && String(candidateId) === itemRoomId,
        ),
      );
      if (!room) {
        throw new BookingReviewError(
          "This room could not be found for the selected property. Return to the property and choose an available room.",
          "ROOM_NOT_FOUND",
          404,
          { returnPath: buildBookingReturnPath(selection) },
        );
      }
    }

    const itemNightlyRate = validPositiveNumber(room.price, room.prices, room.pricePerNight, room.nightlyRate);
    if (!itemNightlyRate) {
      throw new BookingReviewError(
        `The selected room "${asText(room.type || room.name) || itemRoomId}" does not have a valid current price. Payment is unavailable until the property rate is corrected.`,
        "PRICE_NOT_FOUND",
        409,
        { returnPath: buildBookingReturnPath(selection) },
      );
    }

    const itemCapacity = validPositiveNumber(room.availability, room.inventory, room.units);
    if (!itemCapacity) {
      throw new BookingReviewError(
        "Room availability cannot currently be confirmed. Please choose another room or contact support.",
        "INVENTORY_UNAVAILABLE",
        409,
        { returnPath: buildBookingReturnPath(selection) },
      );
    }
    const itemMaxGuests = validPositiveNumber(room.maxGuests, property.maxGuests);
    if (!itemMaxGuests) {
      throw new BookingReviewError(
        "Guest capacity is not configured for the selected room. Payment is unavailable until the property provides an occupancy limit.",
        "OCCUPANCY_UNAVAILABLE",
        409,
        { returnPath: buildBookingReturnPath(selection) },
      );
    }
    if (itemMaxGuests && guests > itemMaxGuests * item.roomCount) {
      // Capacity is validated against the aggregate below; per-room overflow
      // is still caught there. Skip the per-item early exit for multi-room
      // bookings so guests can be distributed across categories.
      if (normalizedRoomItems.length === 1) {
        throw new BookingReviewError(
          `This selection supports up to ${itemMaxGuests * item.roomCount} guests.`,
          "OCCUPANCY_EXCEEDED",
          409,
          { returnPath: buildBookingReturnPath(selection) },
        );
      }
    }
    if (item.roomCount > itemCapacity) {
      throw new BookingReviewError(
        "The selected number of rooms is not available.",
        "ROOMS_UNAVAILABLE",
        409,
        { returnPath: buildBookingReturnPath(selection) },
      );
    }
    await checkRoomAvailability(
      db,
      property,
      source,
      selection,
      room,
      itemCapacity,
      itemRoomId,
      item.roomCount,
    );
    resolvedItems.push({
      roomId: itemRoomId,
      room,
      roomCount: item.roomCount,
      nightlyRate: itemNightlyRate,
      capacity: itemCapacity,
      maxGuests: itemMaxGuests,
      isEntireProperty,
    });
  }

  const aggregateGuestCapacity = resolvedItems.reduce(
    (sum, item) => sum + item.maxGuests * item.roomCount,
    0,
  );
  if (aggregateGuestCapacity > 0 && guests > aggregateGuestCapacity) {
    throw new BookingReviewError(
      `This selection supports up to ${aggregateGuestCapacity} guests.`,
      "OCCUPANCY_EXCEEDED",
      409,
      { returnPath: buildBookingReturnPath(selection) },
    );
  }

  // Per-room-category pricing: deals, discounts and custom accommodation tax
  // slabs are evaluated independently for every selected room category.
  const roomCharges: RoomChargeLine[] = [];
  const roomQuoteItems: RoomQuoteItem[] = [];
  const appliedDeals: Array<DealPriceBreakdown | null> = [];
  const itemTaxBreakdowns: TaxBreakdown[] = [];
  let originalAccommodation = 0;
  let baseAmount = 0;
  let discount = 0;

  for (const item of resolvedItems) {
    const itemOriginal = roundMoney(item.nightlyRate * nights * item.roomCount);
    const itemDeal = await findBestDealForStay(db, {
      property,
      propertySource: source,
      roomId: item.roomId,
      checkIn,
      checkOut,
      roomsCount: item.roomCount,
      baseNightlyRate: item.nightlyRate,
    });
    const itemDiscount = itemDeal ? itemDeal.discountAmount : 0;
    const itemBase = itemDeal ? itemDeal.discountedAccommodation : itemOriginal;

    // Custom accommodation tax slabs (5%/12%/18%) are applied to the individual
    // room price per night — never to the combined booking amount. When a
    // free-night deal supplies a nightly breakdown, complimentary nights are
    // excluded from the taxable room-nights.
    const paidNightlyRates =
      itemDeal?.discountType === "free_night" &&
      Array.isArray(itemDeal.nightlyBreakdown) &&
      itemDeal.nightlyBreakdown.length > 0
        ? itemDeal.nightlyBreakdown
            .filter((night) => !night.isFree)
            .map((night) => night.rate)
        : undefined;
    const itemTaxBreakdown = calculateAccommodationTax(
      item.nightlyRate,
      nights,
      item.roomCount,
      paidNightlyRates,
    );

    originalAccommodation = roundMoney(originalAccommodation + itemOriginal);
    baseAmount = roundMoney(baseAmount + itemBase);
    discount = roundMoney(discount + itemDiscount);
    itemTaxBreakdowns.push(itemTaxBreakdown);
    appliedDeals.push(itemDeal);
    roomCharges.push({
      roomId: item.roomId,
      name:
        asText(item.room.type || item.room.name || item.room.roomType) ||
        (item.isEntireProperty ? "Entire property" : "Selected room"),
      nightlyRate: item.nightlyRate,
      roomCount: item.roomCount,
      nights,
      originalAmount: itemOriginal,
      discountAmount: itemDiscount,
      amount: itemBase,
      taxBreakdown: itemTaxBreakdown,
      dealTitle: itemDeal?.title,
    });
    roomQuoteItems.push({
      id: item.roomId,
      name:
        asText(item.room.type || item.room.name || item.room.roomType) ||
        (item.isEntireProperty ? "Entire property" : "Selected room"),
      bedType: asText(item.room.bedType) || undefined,
      size: validPositiveNumber(item.room.size, item.room.area) || undefined,
      maxGuests: item.maxGuests || undefined,
      roomView: asText(item.room.roomView || item.room.view) || undefined,
      mealPlan: asText(item.room.mealPlan || item.room.meals) || undefined,
      amenities: asStringList(item.room.amenities),
      images: safeImages(item.room.images, item.room.image),
      nightlyRate: item.nightlyRate,
      roomCount: item.roomCount,
      isEntireProperty: item.isEntireProperty || undefined,
    });
  }

  const taxBreakdown = mergeTaxBreakdowns(itemTaxBreakdowns);
  const taxes = taxBreakdown.totalTax;
  const platformRate = rateOrDefault(property.commissionRate, propertyType === "hotel" ? 10 : 5);
  // Yatra Expertz does not charge any platform/service fee to customers.
  // The only charges are the accommodation amount, custom accommodation tax,
  // and any explicitly configured additional charges (currently none).
  const platformFee = 0;
  const total = roundMoney(baseAmount + taxes + platformFee);
  // For display purposes, we still store the effective tax rate
  const effectiveTaxRate = baseAmount > 0 ? roundMoney((taxes / baseAmount) * 100) : 0;
  const calculatedAt = new Date().toISOString();
  // Centralized cancellation policy managed by Super Admin. Applies to all
  // hotels and homestays; owners cannot override it.
  const cancellationPolicyDoc = await getPublishedCancellationPolicy(db);
  const cancellationSummary = cancellationPolicyDoc
    ? cancellationPolicySummary(cancellationPolicyDoc)
    : "";
  const policiesSource = property.policies && typeof property.policies === "object"
    ? property.policies
    : {};
  const checkInTime = asText(property.checkInTime || property.checkinTime);
  const checkOutTime = asText(property.checkOutTime || property.checkoutTime);
  const policyValues: Record<string, string | string[] | null> = {
    cancellation: cancellationSummary || null,
    refund: asText(policiesSource.refund || property.refundPolicy) || null,
    checkIn: asText(
      policiesSource.checkIn ||
        property.checkInRequirements ||
        property.checkInInstructions,
    ) || null,
    checkOut: asText(
      policiesSource.checkOut ||
        property.checkOutRequirements ||
        property.checkOutInstructions,
    ) || null,
    checkInTime: checkInTime || null,
    checkOutTime: checkOutTime || null,
    identification: asText(
      property.identificationRequirements || property.idRequirements,
    ) || null,
    pets: asText(policiesSource.pets || property.petPolicy) || null,
    houseRules: asStringList(property.houseRules || policiesSource.houseRules),
    restrictions: asStringList(property.restrictions || policiesSource.restrictions),
    // Must Read Rules — per-property guest rules managed by Super Admin/Owner.
    guestProfile: asText(policiesSource.guestProfile || property.guestProfileRules) || null,
    idProof: asText(policiesSource.idProof || property.idProofRequirements) || null,
    smoking: asText(policiesSource.smoking || property.smokingPolicy) || null,
    alcohol: asText(policiesSource.alcohol || property.alcoholPolicy) || null,
    accessibility: asText(policiesSource.accessibility || property.accessibilityInfo) || null,
    infantPolicy: asText(policiesSource.infantPolicy || property.infantPolicy) || null,
    childPolicy: asText(policiesSource.childPolicy || property.childPolicy) || null,
    extraBedPolicy: asText(policiesSource.extraBedPolicy || property.extraBedPolicy) || null,
    otherRules: asText(policiesSource.otherRules) || null,
  };
  const requiredPoliciesMissing: string[] = [];
  if (!cancellationSummary) requiredPoliciesMissing.push("cancellation policy");
  if (!checkInTime) requiredPoliciesMissing.push("check-in time");
  if (!checkOutTime) requiredPoliciesMissing.push("check-out time");
  const policyVersion = createHash("sha256")
    .update(
      JSON.stringify({
        policyValues,
        roomItems: normalizedRoomItems,
        propertyId,
      }),
    )
    .digest("hex");

  const firstItem = resolvedItems[0];
  const firstRoom = firstItem.room;
  const firstMaxGuests = firstItem.maxGuests;
  const pricing = {
    currency: "INR" as const,
    nightlyRate: firstItem.nightlyRate,
    roomCount: totalRooms,
    nights,
    originalAccommodation,
    accommodation: baseAmount,
    taxes,
    taxBreakdown,
    roomCharges,
    taxConfigVersion: ACCOMMODATION_TAX_CONFIG_VERSION,
    calculatedAt,
    platformFee,
    discount,
    additionalCharges: 0,
    total,
    fullPaymentAmount: total,
    advancePaymentAmount:
      propertyType === "hotel" && platformFee > 0 ? platformFee : null,
    balanceAtProperty:
      propertyType === "hotel" && platformFee > 0
        ? roundMoney(total - platformFee)
        : null,
    taxRate: effectiveTaxRate,
    platformRate,
  };
  return {
    property: {
      id: String(property._id),
      type: propertyType,
      name: asText(property.name || property.propertyName || property.hotelName || property.title) || "Property",
      category: asText(property.category || property.propertyCategory || property.type) || undefined,
      starCategory: validPositiveNumber(property.starCategory, property.stars) || undefined,
      rating: validPositiveNumber(property.rating, property.averageRating) || undefined,
      reviewCount: validPositiveNumber(property.reviews, property.reviewCount) || undefined,
      location: asText(property.city || property.location || property.destination) || undefined,
      address: readAddress(property) || undefined,
      images: safeImages(property.image, property.images, property.photos),
      checkInTime: checkInTime || undefined,
      checkOutTime: checkOutTime || undefined,
      policies: policyValues,
      policyVersion,
      requiredPoliciesMissing,
    },
    room: {
      id: firstItem.roomId,
      name: roomCharges[0]?.name || "Selected room",
      bedType: asText(firstRoom.bedType) || undefined,
      size: validPositiveNumber(firstRoom.size, firstRoom.area) || undefined,
      maxGuests: firstMaxGuests || undefined,
      roomView: asText(firstRoom.roomView || firstRoom.view) || undefined,
      mealPlan: asText(firstRoom.mealPlan || firstRoom.meals) || undefined,
      amenities: asStringList(firstRoom.amenities),
      images: safeImages(firstRoom.images, firstRoom.image),
      cancellationPolicy: cancellationSummary || undefined,
    },
    rooms: roomQuoteItems,
    selection: { ...selection, nights },
    pricing,
    appliedDeal: appliedDeals[0] || null,
    appliedDeals,
    policyVersion,
    cancellationPolicy: cancellationPolicyDoc
      ? {
          policyId: String(cancellationPolicyDoc._id),
          version: cancellationPolicyDoc.version,
          title: cancellationPolicyDoc.title,
          thresholdHours: cancellationPolicyDoc.cancellationThresholdHours,
          rules: cancellationPolicyDoc.cancellationRules,
          conditions: cancellationPolicyDoc.conditions,
          summary: cancellationSummary,
          effectiveFrom: cancellationPolicyDoc.effectiveFrom.toISOString(),
        }
      : {
          policyId: "",
          version: "",
          title: "Yatra Expertz Cancellation Policy",
          thresholdHours: 0,
          rules: [],
          conditions: [],
          summary: "",
          effectiveFrom: new Date(0).toISOString(),
        },
  };
}

export function calculatePriceVersion(quote: QuoteSnapshot): string {
  const { pricing } = quote;
  return createHash("sha256")
    .update(JSON.stringify({
      nightlyRate: pricing.nightlyRate,
      rooms: pricing.roomCount,
      nights: pricing.nights,
      originalAccommodation: pricing.originalAccommodation,
      discount: pricing.discount,
      dealId: quote.appliedDeal?.dealId || "",
      dealVersion: quote.appliedDeal?.dealVersion || 0,
      accommodation: pricing.accommodation,
      taxes: pricing.taxes,
      taxBreakdown: pricing.taxBreakdown,
      taxConfigVersion: pricing.taxConfigVersion,
      roomCharges: pricing.roomCharges,
      platformFee: pricing.platformFee,
      total: pricing.total,
    }))
    .digest("hex");
}

export function getBookingReviewToken(request: Request): string {
  const cookieHeader = request.headers.get("cookie") || "";
  const pair = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${BOOKING_REVIEW_COOKIE}=`));
  return pair ? decodeURIComponent(pair.slice(BOOKING_REVIEW_COOKIE.length + 1)) : "";
}

export function hashBookingReviewToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export async function findBookingReviewSession(request: Request, db: Db) {
  const token = getBookingReviewToken(request);
  if (!token || token.length < 32) return null;
  return db.collection("booking_review_quotes").findOne({
    tokenHash: hashBookingReviewToken(token),
  });
}

export function createBookingReviewToken(): string {
  return randomBytes(32).toString("base64url");
}

export async function getValidatedUserId(request: Request): Promise<ObjectId | null> {
  const cookieToken = getCookieValue(request, "accessToken");
  const ownerCookieToken = getCookieValue(request, "ownerToken");
  const bearerToken = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") || "";
  const token = cookieToken || ownerCookieToken || bearerToken;
  if (!token) return null;

  const travelerPayload = verifyAccessToken(token);
  if (travelerPayload?.userId && ObjectId.isValid(travelerPayload.userId)) {
    return new ObjectId(travelerPayload.userId);
  }

  let ownerPayload: any = null;
  try {
    ownerPayload = jwt.verify(token, process.env.JWT_SECRET || "your-secret-key");
  } catch {
    ownerPayload = null;
  }
  const ownerId = ownerPayload?.userId || ownerPayload?.id;
  if (ownerId && ObjectId.isValid(ownerId)) {
    return new ObjectId(ownerId);
  }
  return null;
}

function getCookieValue(request: Request, name: string): string {
  const cookieHeader = request.headers.get("cookie") || "";
  const pair = cookieHeader
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return pair ? decodeURIComponent(pair.slice(name.length + 1)) : "";
}

export function publicBookingQuote(
  quoteRecord: Record<string, any>,
  snapshot: QuoteSnapshot,
) {
  const customerPricing = {
    currency: snapshot.pricing.currency,
    nightlyRate: snapshot.pricing.nightlyRate,
    roomCount: snapshot.pricing.roomCount,
    nights: snapshot.pricing.nights,
    originalAccommodation: snapshot.pricing.originalAccommodation,
    accommodation: snapshot.pricing.accommodation,
    taxes: snapshot.pricing.taxes,
    taxBreakdown: snapshot.pricing.taxBreakdown,
    roomCharges: snapshot.pricing.roomCharges,
    taxConfigVersion: snapshot.pricing.taxConfigVersion,
    calculatedAt: snapshot.pricing.calculatedAt,
    otherCharges: snapshot.pricing.platformFee,
    discount: snapshot.pricing.discount,
    additionalCharges: snapshot.pricing.additionalCharges,
    total: snapshot.pricing.total,
    fullPaymentAmount: snapshot.pricing.fullPaymentAmount,
    advancePaymentAmount: snapshot.pricing.advancePaymentAmount,
    balanceAtProperty: snapshot.pricing.balanceAtProperty,
  };
  return {
    property: snapshot.property,
    room: snapshot.room,
    rooms: snapshot.rooms,
    selection: snapshot.selection,
    pricing: customerPricing,
    appliedDeal: snapshot.appliedDeal,
    appliedDeals: snapshot.appliedDeals,
    paymentOption: quoteRecord.paymentOption || "full",
    checkoutStarted: Boolean(quoteRecord.bookingId),
    guestDetails: quoteRecord.guestDetails || {
      name: "",
      email: "",
      phone: "",
      specialRequests: "",
    },
    policyVersion: snapshot.policyVersion,
    priceChanged:
      quoteRecord.acceptedPriceVersion !== calculatePriceVersion(snapshot),
    returnPath: buildBookingReturnPath(snapshot.selection),
    expiresAt: quoteRecord.expiresAt,
    cancellationPolicy: snapshot.cancellationPolicy,
  };
}

export function sanitizeGuestDetails(value: unknown) {
  const source = value && typeof value === "object"
    ? value as Record<string, unknown>
    : {};
  const name = asText(source.name || source.guestName).slice(0, 120);
  const email = asText(source.email || source.guestEmail).toLowerCase().slice(0, 254);
  const phone = asText(source.phone || source.guestPhone).slice(0, 32);
  const specialRequests = asText(source.specialRequests).slice(0, 1000);
  return { name, email, phone, specialRequests };
}

export function validateGuestDetails(value: unknown) {
  const guestDetails = sanitizeGuestDetails(value);
  const digits = guestDetails.phone.replace(/\D/g, "");
  if (guestDetails.name.length < 2) {
    throw new BookingReviewError("Enter the guest's full name.", "GUEST_NAME_REQUIRED");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guestDetails.email)) {
    throw new BookingReviewError("Enter a valid email address.", "GUEST_EMAIL_INVALID");
  }
  if (digits.length < 7 || digits.length > 15) {
    throw new BookingReviewError(
      "Enter a valid mobile number, including the country code.",
      "GUEST_PHONE_INVALID",
    );
  }
  return guestDetails;
}

export function validatePaymentOption(value: unknown, quote: QuoteSnapshot): PaymentOption {
  if (value === "commission") {
    if (!quote.pricing.advancePaymentAmount || quote.pricing.advancePaymentAmount <= 0) {
      throw new BookingReviewError(
        "The booking advance option is not available for this property.",
        "ADVANCE_UNAVAILABLE",
      );
    }
    return "commission";
  }
  if (value === "full" || value == null || value === "") return "full";
  throw new BookingReviewError("Select a valid payment option.", "INVALID_PAYMENT_OPTION");
}

export async function createPendingBookingFromReview(
  request: Request,
  body: Record<string, unknown>,
  db: Db,
) {
  const quoteRecord = await findBookingReviewSession(request, db);
  if (!quoteRecord) {
    throw new BookingReviewError(
      "Your booking review session expired. Return to the property and start again.",
      "QUOTE_EXPIRED",
      410,
    );
  }
  if (new Date(quoteRecord.expiresAt).getTime() <= Date.now()) {
    throw new BookingReviewError(
      "Your booking review session expired. Return to the property and start again.",
      "QUOTE_EXPIRED",
      410,
      { returnPath: buildBookingReturnPath(quoteRecord.selection) },
    );
  }
  if (body.acceptedTerms !== true) {
    throw new BookingReviewError(
      "Review and accept the booking terms before continuing to payment.",
      "TERMS_REQUIRED",
    );
  }

  // Resolve the booking customer identity authoritatively from the session.
  const sessionUserId = await getValidatedUserId(request);
  if (!sessionUserId) {
    throw new BookingReviewError(
      "Please log in to complete your booking.",
      "AUTH_REQUIRED",
      401,
    );
  }
  if (quoteRecord.userId) {
    const intentOwner = new ObjectId(String(quoteRecord.userId));
    if (!intentOwner.equals(sessionUserId)) {
      throw new BookingReviewError(
        "This booking session belongs to a different account.",
        "BOOKING_OWNERSHIP_MISMATCH",
        403,
      );
    }
  }

  const quoteId = quoteRecord._id as ObjectId;
  const bookings = db.collection("bookings");
  const existingBooking = await bookings.findOne({ _id: quoteId });
  if (existingBooking) {
    if (
      existingBooking.paymentStatus === "paid" ||
      existingBooking.bookingStatus === "confirmed"
    ) {
      throw new BookingReviewError(
        "This booking has already been paid. View its confirmation details.",
        "BOOKING_ALREADY_PAID",
        409,
      );
    }
    if (
      existingBooking.paymentStatus !== "pending" ||
      existingBooking.bookingStatus !== "pending" ||
      new Date(existingBooking.paymentExpiresAt || 0).getTime() <= Date.now()
    ) {
      throw new BookingReviewError(
        "This payment attempt is no longer available. Return to the property and start a new booking.",
        "BOOKING_NOT_PAYABLE",
        409,
      );
    }
    const existingOwner = existingBooking.userId
      ? new ObjectId(existingBooking.userId)
      : null;
    if (existingOwner && !existingOwner.equals(sessionUserId)) {
      throw new BookingReviewError(
        "This booking does not belong to your account.",
        "BOOKING_OWNERSHIP_MISMATCH",
        403,
      );
    }
    return existingBooking;
  }

  const snapshot = await buildAuthoritativeQuote(db, quoteRecord.selection);
  if (snapshot.property.requiredPoliciesMissing.length > 0) {
    throw new BookingReviewError(
      `Payment is unavailable because this property has not provided its ${snapshot.property.requiredPoliciesMissing.join(", ")}.`,
      "POLICY_INFORMATION_MISSING",
      409,
      { returnPath: buildBookingReturnPath(snapshot.selection) },
    );
  }
  if (body.acceptedPolicyVersion !== snapshot.policyVersion) {
    throw new BookingReviewError(
      "The property policies changed. Review the current policies and accept them before continuing.",
      "POLICY_VERSION_CHANGED",
      409,
      { returnPath: buildBookingReturnPath(snapshot.selection) },
    );
  }
  if (quoteRecord.acceptedPriceVersion !== calculatePriceVersion(snapshot)) {
    throw new BookingReviewError(
      "The booking price changed since you reviewed it. Accept the updated amount before continuing.",
      "PRICE_CHANGED",
      409,
      { returnPath: buildBookingReturnPath(snapshot.selection) },
    );
  }

  const guestDetails = validateGuestDetails(body.guestDetails);
  const paymentOption = validatePaymentOption(
    body.paymentOption || quoteRecord.paymentOption,
    snapshot,
  );
  const { property, source } = await findProperty(
    db,
    snapshot.selection.propertyType,
    snapshot.selection.propertyId,
  );
  const propertyId = ObjectId.isValid(snapshot.property.id)
    ? new ObjectId(snapshot.property.id)
    : snapshot.property.id;
  const ownerId = property.ownerId && ObjectId.isValid(String(property.ownerId))
    ? new ObjectId(String(property.ownerId))
    : property.ownerId || null;
  const amountToPay = paymentOption === "commission"
    ? snapshot.pricing.advancePaymentAmount
    : snapshot.pricing.fullPaymentAmount;
  if (!amountToPay || amountToPay <= 0) {
    throw new BookingReviewError("The payable amount is invalid.", "INVALID_PAYMENT_AMOUNT", 409);
  }

  // Atomically reserve deal usage slots for every eligible room category.
  const reservedDealIds: string[] = [];
  const uniqueDealIds = [
    ...new Set(
      snapshot.appliedDeals
        .filter((deal): deal is DealPriceBreakdown => Boolean(deal?.dealId))
        .map((deal) => deal.dealId),
    ),
  ];
  for (const dealId of uniqueDealIds) {
    const reserved = await reserveDealUsageSlot(db, dealId);
    if (!reserved) {
      for (const reservedId of reservedDealIds) {
        await releaseDealUsageSlot(db, reservedId).catch(() => {});
      }
      throw new BookingReviewError(
        "This promotional deal just reached its maximum booking limit. Please review the updated price.",
        "DEAL_LIMIT_REACHED",
        409,
        { returnPath: buildBookingReturnPath(snapshot.selection) },
      );
    }
    reservedDealIds.push(dealId);
  }

  const now = new Date();
  const policyAcceptance = {
    termsVersion: BOOKING_REVIEW_TERMS_VERSION,
    policyVersion: snapshot.policyVersion,
    acceptedAt: now,
    acceptedText:
      "I have reviewed my booking details and agree to the applicable Terms & Conditions, cancellation policy and property policies.",
  };
  const buildDealSnapshot = (deal: DealPriceBreakdown, charge?: RoomChargeLine) => ({
    dealId: deal.dealId,
    dealVersion: deal.dealVersion,
    title: deal.title,
    propertyId: snapshot.property.id,
    roomId: charge?.roomId || snapshot.selection.roomId,
    discountType: deal.discountType,
    discountValue: deal.discountValue,
    discountUnit: deal.discountUnit,
    freeNightConfig: deal.freeNightConfig || null,
    paidNights: deal.paidNights ?? snapshot.selection.nights,
    freeNights: deal.freeNights ?? 0,
    complimentaryDates: deal.complimentaryDates || [],
    nightlyBreakdown: deal.nightlyBreakdown || [],
    bookingEndDate: deal.bookingEndDate,
    stayStartDate: deal.stayStartDate,
    stayEndDate: deal.stayEndDate,
    minimumNights: deal.minimumNights,
    applicableDays: deal.applicableDays,
    additionalTerms: deal.additionalTerms,
    originalAccommodation: charge?.originalAmount ?? snapshot.pricing.originalAccommodation,
    discountAmount: charge?.discountAmount ?? snapshot.pricing.discount,
    discountedAccommodation: charge?.amount ?? snapshot.pricing.accommodation,
    taxes: charge?.taxBreakdown.totalTax ?? snapshot.pricing.taxes,
    platformFee: snapshot.pricing.platformFee,
    totalBookingAmount: snapshot.pricing.total,
    amountToPay,
    balanceAtProperty: paymentOption === "commission"
      ? roundMoney(snapshot.pricing.total - amountToPay)
      : 0,
    cancellationPolicyId: snapshot.cancellationPolicy.policyId,
    cancellationPolicyVersion: snapshot.cancellationPolicy.version,
    quoteAcceptedAt: now,
  });
  const dealSnapshots = snapshot.appliedDeals
    .map((deal, index) => (deal ? buildDealSnapshot(deal, snapshot.pricing.roomCharges[index]) : null))
    .filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
  const dealSnapshot = dealSnapshots[0] || null;
  const bookingRoomItems = snapshot.pricing.roomCharges.map((charge) => ({
    roomId: charge.roomId,
    roomName: charge.name,
    roomCount: charge.roomCount,
    nightlyRate: charge.nightlyRate,
    nights: charge.nights,
    originalAmount: charge.originalAmount,
    discountAmount: charge.discountAmount,
    amount: charge.amount,
    taxBreakdown: charge.taxBreakdown,
    dealTitle: charge.dealTitle || null,
  }));
  const roomTypeLabel = snapshot.pricing.roomCharges
    .map((charge) =>
      charge.roomCount > 1
        ? `${charge.name} × ${charge.roomCount}`
        : charge.name,
    )
    .join(" + ");
  const booking = {
    _id: quoteId,
    ...(snapshot.selection.propertyType === "hotel"
      ? { hotelId: propertyId }
      : { homestayId: propertyId }),
    propertySource: source,
    propertyName: snapshot.property.name,
    propertyType: snapshot.selection.propertyType,
    roomId: snapshot.selection.roomId,
    roomType: roomTypeLabel || snapshot.room.name,
    roomItems: bookingRoomItems,
    // Customer identity is resolved from the authenticated session, never the
    // request body. The property owner is recorded separately as ownerId.
    userId: sessionUserId,
    ownerId,
    guestName: guestDetails.name,
    guestEmail: guestDetails.email,
    guestPhone: guestDetails.phone,
    specialRequests: guestDetails.specialRequests,
    checkin: snapshot.selection.checkIn,
    checkout: snapshot.selection.checkOut,
    guests: snapshot.selection.guests,
    rooms: snapshot.selection.rooms,
    nights: snapshot.selection.nights,
    originalAccommodation: snapshot.pricing.originalAccommodation,
    discountAmount: snapshot.pricing.discount,
    basePrice: snapshot.pricing.accommodation,
    taxes: snapshot.pricing.taxes,
    taxRate: snapshot.pricing.taxRate,
    platformFee: snapshot.pricing.platformFee,
    commissionRate: snapshot.pricing.platformRate,
    totalPrice: snapshot.pricing.total,
    pricing: {
      originalAccommodation: snapshot.pricing.originalAccommodation,
      discountAmount: snapshot.pricing.discount,
      accommodation: snapshot.pricing.accommodation,
      taxes: snapshot.pricing.taxes,
      taxBreakdown: snapshot.pricing.taxBreakdown,
      taxAmount: snapshot.pricing.taxes,
      roomCharges: snapshot.pricing.roomCharges,
      taxConfigVersion: snapshot.pricing.taxConfigVersion,
      calculatedAt: snapshot.pricing.calculatedAt,
      platformFee: snapshot.pricing.platformFee,
      totalPrice: snapshot.pricing.total,
      currency: "INR",
    },
    ...(dealSnapshot
      ? { dealId: dealSnapshot.dealId, dealSnapshot, dealSnapshots }
      : {}),
    paymentOption,
    amountToPay,
    balanceDueAtHotel: paymentOption === "commission"
      ? roundMoney(snapshot.pricing.total - amountToPay)
      : 0,
    paymentStatus: "pending",
    bookingStatus: "pending",
    paymentGateway: "cashfree",
    bookingReference: `BK${Date.now()}${randomBytes(4).toString("hex").toUpperCase()}`,
    bookingQuoteId: quoteId.toHexString(),
    policyAcceptance,
    // Immutable snapshot of the centralized cancellation policy the customer
    // accepted. Never changes even if the Super Admin updates the global policy.
    cancellationPolicy: snapshot.cancellationPolicy,
    refundStatus: "none",
    createdAt: now,
    updatedAt: now,
    paymentExpiresAt: new Date(now.getTime() + BOOKING_REVIEW_TTL_MS),
  };

  await db.collection("booking_review_quotes").updateOne(
    { _id: quoteId },
    {
      $set: {
        userId: sessionUserId,
        guestDetails,
        paymentOption,
        termsAcceptedAt: now,
        acceptedPolicyVersion: snapshot.policyVersion,
        lockedSnapshot: snapshot,
        updatedAt: now,
      },
    },
  );
  try {
    await bookings.insertOne(booking);
  } catch (error) {
    for (const reservedId of reservedDealIds) {
      await releaseDealUsageSlot(db, reservedId).catch(() => {});
    }
    if (!(error && typeof error === "object" && "code" in error && error.code === 11000)) {
      throw error;
    }
  }
  const createdBooking = await bookings.findOne({ _id: quoteId });
  if (!createdBooking) {
    throw new BookingReviewError(
      "The pending booking could not be created. Please retry.",
      "BOOKING_CREATE_FAILED",
      500,
    );
  }
  await db.collection("booking_review_quotes").updateOne(
    { _id: quoteId },
    { $set: { bookingId: quoteId, updatedAt: new Date() } },
  );
  return createdBooking;
}

export function buildBookingQuoteSelection(value: Record<string, unknown>): BookingSelection {
  const propertyType = value.propertyType;
  const roomItems = Array.isArray(value.roomItems)
    ? value.roomItems
        .map((item) => {
          const source = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
          return {
            roomId: asText(source.roomId ?? source.id),
            roomCount: Number(source.roomCount ?? source.rooms ?? source.count ?? 1),
          };
        })
        .filter((item) => item.roomId)
    : undefined;
  return {
    propertyType: propertyType === "hotel" ? "hotel" : propertyType === "homestay" ? "homestay" : ("" as StayType),
    propertyId: asText(value.propertyId),
    roomId: asText(value.roomId),
    checkIn: asText(value.checkIn || value.checkin),
    checkOut: asText(value.checkOut || value.checkout),
    rooms: Number(value.rooms || value.roomCount || 1),
    guests: Number(value.guests || 1),
    roomItems: roomItems && roomItems.length > 0 ? roomItems : undefined,
  };
}
