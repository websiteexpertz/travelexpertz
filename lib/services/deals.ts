/* eslint-disable @typescript-eslint/no-explicit-any */
import { ObjectId, type Db } from "mongodb";

export const DEALS_COLLECTION = "deals";
export const IST_TIMEZONE = "Asia/Kolkata";

export type DealDiscountType = "percentage" | "fixed" | "free_night";
export type DealRoomScope = "all" | "selected";
export type DealApplicableDays = "all" | "weekdays" | "weekends";
export type DealPublicationStatus = "draft" | "published" | "paused";
export type DealApprovalStatus = "approved" | "pending" | "rejected";
export type FreeNightApplicationMode = "once" | "repeat";
export type ComputedDealStatus =
  | "active"
  | "scheduled"
  | "expired"
  | "paused"
  | "draft"
  | "disabled"
  | "pending_approval"
  | "rejected";

export interface FreeNightConfiguration {
  paidNights: number;
  freeNights: number;
  applicationMode: FreeNightApplicationMode;
  minimumEligibleStay: number;
  complimentaryNightSelection: "lowest_priced_eligible";
}

export interface DealDocument {
  _id: ObjectId;
  propertyId: ObjectId | string;
  propertySource: "ownerproperties" | "hotels" | "homestays";
  propertyType: "hotel" | "homestay";
  ownerId: ObjectId | string;
  title: string;
  description: string;
  roomScope: DealRoomScope;
  applicableRoomIds: string[];
  discountType: DealDiscountType;
  discountValue: number;
  discountUnit: "percent" | "per_room_per_night" | "free_night";
  freeNightConfig?: FreeNightConfiguration | null;
  bookingStartDate: string; // YYYY-MM-DD in Asia/Kolkata
  bookingEndDate: string; // YYYY-MM-DD in Asia/Kolkata
  bookingStartAt: Date;
  bookingEndAt: Date;
  stayStartDate: string; // YYYY-MM-DD
  stayEndDate: string; // YYYY-MM-DD
  minimumNights: number | null;
  applicableDays: DealApplicableDays;
  maximumBookings: number | null;
  usedBookings: number;
  additionalTerms: string;
  publicationStatus: DealPublicationStatus;
  approvalStatus: DealApprovalStatus;
  adminDisabled?: boolean;
  adminDisabledReason?: string;
  adminUpdatedBy?: string;
  version: number;
  createdAt: Date;
  updatedAt: Date;
  publishedAt?: Date | null;
  pausedAt?: Date | null;
}

export interface NightlyDealBreakdownItem {
  date: string;
  rate: number;
  isFree: boolean;
  discount: number;
}

export interface DealPriceBreakdown {
  dealId: string;
  dealVersion: number;
  title: string;
  discountType: DealDiscountType;
  discountValue: number;
  discountUnit: "percent" | "per_room_per_night" | "free_night";
  freeNightConfig?: FreeNightConfiguration | null;
  paidNights?: number;
  freeNights?: number;
  complimentaryDates?: string[];
  nightlyBreakdown?: NightlyDealBreakdownItem[];
  originalAccommodation: number;
  discountAmount: number;
  discountedAccommodation: number;
  eligibleNights: number;
  totalNights: number;
  perNightSavings: number;
  bookingEndDate: string;
  stayStartDate: string;
  stayEndDate: string;
  minimumNights: number | null;
  applicableDays: DealApplicableDays;
  additionalTerms: string;
}

let indexesEnsured = false;

export async function ensureDealIndexes(db: Db): Promise<void> {
  if (indexesEnsured) return;
  try {
    const col = db.collection(DEALS_COLLECTION);
    await Promise.all([
      col.createIndex({ ownerId: 1, updatedAt: -1 }),
      col.createIndex({ propertyId: 1, publicationStatus: 1, approvalStatus: 1 }),
      col.createIndex({ publicationStatus: 1, approvalStatus: 1, bookingStartAt: 1, bookingEndAt: 1 }),
      col.createIndex({ stayStartDate: 1, stayEndDate: 1 }),
    ]);
    indexesEnsured = true;
  } catch (err) {
    console.error("[Deals] Index creation error:", err);
  }
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Returns today's calendar date (YYYY-MM-DD) in Asia/Kolkata.
 */
export function getTodayIstDateString(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value || "2026";
  const month = parts.find((p) => p.type === "month")?.value || "01";
  const day = parts.find((p) => p.type === "day")?.value || "01";
  return `${year}-${month}-${day}`;
}

export function isValidDateOnly(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return false;
  const parsed = new Date(`${value.trim()}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value.trim();
}

/**
 * Converts a YYYY-MM-DD business date in Asia/Kolkata to UTC Date at start or inclusive end of day.
 */
export function istDateBoundaryToUtc(dateStr: string, boundary: "start" | "end"): Date {
  const suffix = boundary === "start" ? "T00:00:00.000+05:30" : "T23:59:59.999+05:30";
  return new Date(`${dateStr}${suffix}`);
}

/**
 * Returns day of week (0 = Sun ... 6 = Sat) for a YYYY-MM-DD date string.
 */
export function getDayOfWeek(dateStr: string): number {
  const d = new Date(`${dateStr}T12:00:00.000Z`);
  return d.getUTCDay();
}

export function isWeekendDate(dateStr: string, weekendDays?: number[]): boolean {
  const dow = getDayOfWeek(dateStr);
  if (Array.isArray(weekendDays) && weekendDays.length > 0) {
    return weekendDays.includes(dow);
  }
  return dow === 0 || dow === 6; // Default Saturday & Sunday
}

export function doesDateMatchApplicableDays(
  dateStr: string,
  applicableDays: DealApplicableDays,
  weekendDays?: number[],
): boolean {
  if (applicableDays === "all") return true;
  const weekend = isWeekendDate(dateStr, weekendDays);
  return applicableDays === "weekends" ? weekend : !weekend;
}

export function isPropertyApprovedAndLive(property: Record<string, any> | null | undefined, source?: string): boolean {
  if (!property) return false;
  if (property.active === false) return false;
  if (source === "ownerproperties" || property.status !== undefined) {
    const status = String(property.status || "").toLowerCase();
    if (status && status !== "approved") return false;
  }
  return true;
}

/**
 * Computes authoritative real-time status of a deal at `now`.
 */
export function computeDealStatus(
  deal: Partial<DealDocument>,
  now: Date = new Date(),
): ComputedDealStatus {
  if (deal.adminDisabled) return "disabled";
  if (deal.approvalStatus === "rejected") return "rejected";
  if (deal.approvalStatus === "pending") return "pending_approval";
  if (deal.publicationStatus === "draft") return "draft";
  if (deal.publicationStatus === "paused") return "paused";

  const endAt = deal.bookingEndAt
    ? new Date(deal.bookingEndAt)
    : deal.bookingEndDate
      ? istDateBoundaryToUtc(deal.bookingEndDate, "end")
      : null;
  const startAt = deal.bookingStartAt
    ? new Date(deal.bookingStartAt)
    : deal.bookingStartDate
      ? istDateBoundaryToUtc(deal.bookingStartDate, "start")
      : null;

  if (endAt && now.getTime() > endAt.getTime()) {
    return "expired";
  }

  // Also mark expired if stayEndDate is strictly before today in IST
  if (deal.stayEndDate) {
    const todayIst = getTodayIstDateString(now);
    if (deal.stayEndDate < todayIst) {
      return "expired";
    }
  }

  if (startAt && now.getTime() < startAt.getTime()) {
    return "scheduled";
  }

  return "active";
}

export function getPropertyRooms(property: Record<string, any>): Array<{
  id: string;
  name: string;
  price: number;
  weekdayPrice?: number;
  weekendPrice?: number;
  availability: number;
}> {
  const rawRooms = Array.isArray(property.rooms) ? property.rooms : [];
  if (rawRooms.length === 0) {
    const basePrice = Number(property.price || 0);
    if (basePrice > 0) {
      return [
        {
          id: "__property__",
          name:
            String(property.type || property.propertyType || "").toLowerCase() === "homestay"
              ? "Entire Homestay"
              : "Standard Room",
          price: basePrice,
          availability: Number(property.availability || 1),
        },
      ];
    }
    return [];
  }

  return rawRooms
    .map((r: any, idx: number) => {
      const id = String(r.id || r._id || r.roomId || `room-${idx}`);
      const price = Number(r.price ?? r.nightlyRate ?? r.pricePerNight ?? 0);
      return {
        id,
        name: String(r.type || r.name || r.roomType || `Room ${idx + 1}`),
        price: Number.isFinite(price) && price > 0 ? price : 0,
        weekdayPrice: Number(r.weekdayPrice) > 0 ? Number(r.weekdayPrice) : undefined,
        weekendPrice: Number(r.weekendPrice) > 0 ? Number(r.weekendPrice) : undefined,
        availability: Number(r.availability ?? r.inventory ?? r.units ?? 1),
      };
    })
    .filter((r) => r.price > 0);
}

/**
 * Calculates single-night discounted rate for a given room rate.
 */
export function calculateDiscountedNightRate(
  originalNightRate: number,
  discountType: DealDiscountType,
  discountValue: number,
): { discountedRate: number; savings: number } {
  if (!Number.isFinite(originalNightRate) || originalNightRate <= 0) {
    return { discountedRate: 0, savings: 0 };
  }
  if (!Number.isFinite(discountValue) || discountValue <= 0) {
    return { discountedRate: originalNightRate, savings: 0 };
  }

  if (discountType === "percentage") {
    const clampedPct = Math.min(Math.max(discountValue, 0), 99.99);
    const savings = roundMoney((originalNightRate * clampedPct) / 100);
    const discountedRate = roundMoney(Math.max(1, originalNightRate - savings));
    return { discountedRate, savings: roundMoney(originalNightRate - discountedRate) };
  }

  // Fixed amount per room per night
  const savings = roundMoney(Math.min(discountValue, Math.max(0, originalNightRate - 1)));
  const discountedRate = roundMoney(originalNightRate - savings);
  return { discountedRate, savings };
}

/**
 * Validates deal configuration against property rooms and business rules.
 */
export function validateDealConfiguration(params: {
  title: unknown;
  roomScope: unknown;
  applicableRoomIds: unknown;
  discountType: unknown;
  discountValue: unknown;
  paidNights?: unknown;
  freeNights?: unknown;
  applicationMode?: unknown;
  bookingStartDate: unknown;
  bookingEndDate: unknown;
  stayStartDate: unknown;
  stayEndDate: unknown;
  minimumNights: unknown;
  applicableDays: unknown;
  maximumBookings: unknown;
  description: unknown;
  additionalTerms: unknown;
  property: Record<string, any>;
}): { ok: true; data: any } | { ok: false; error: string } {
  const title = typeof params.title === "string" ? params.title.trim() : "";
  if (title.length < 3 || title.length > 120) {
    return { ok: false, error: "Deal title must be between 3 and 120 characters." };
  }

  const roomScope: DealRoomScope =
    params.roomScope === "selected" ? "selected" : "all";

  const propertyRooms = getPropertyRooms(params.property);
  if (propertyRooms.length === 0) {
    return {
      ok: false,
      error: "This property has no rooms with valid positive pricing configured.",
    };
  }

  let applicableRoomIds: string[] = [];
  if (roomScope === "selected") {
    const rawIds = Array.isArray(params.applicableRoomIds)
      ? params.applicableRoomIds.map((x) => String(x).trim()).filter(Boolean)
      : [];
    const validRoomIdSet = new Set(propertyRooms.map((r) => r.id));
    applicableRoomIds = Array.from(new Set(rawIds)).filter((id) =>
      validRoomIdSet.has(id),
    );
    if (applicableRoomIds.length === 0) {
      return {
        ok: false,
        error: "Select at least one valid room type for this deal.",
      };
    }
  } else {
    applicableRoomIds = propertyRooms.map((r) => r.id);
  }

  const targetRooms =
    roomScope === "selected"
      ? propertyRooms.filter((r) => applicableRoomIds.includes(r.id))
      : propertyRooms;

  const discountType: DealDiscountType =
    params.discountType === "fixed"
      ? "fixed"
      : params.discountType === "free_night"
        ? "free_night"
        : "percentage";

  let discountValue = Number(params.discountValue);
  let freeNightConfig: FreeNightConfiguration | null = null;

  if (discountType === "free_night") {
    const paidNights = Number(params.paidNights);
    const freeNights = Number(params.freeNights);
    if (!Number.isInteger(paidNights) || paidNights < 1 || paidNights > 60) {
      return {
        ok: false,
        error: "Number of paid nights must be a whole number between 1 and 60.",
      };
    }
    if (!Number.isInteger(freeNights) || freeNights < 1 || freeNights > 30) {
      return {
        ok: false,
        error: "Number of free nights must be a whole number between 1 and 30.",
      };
    }
    const applicationMode: FreeNightApplicationMode =
      params.applicationMode === "repeat" ? "repeat" : "once";
    const minimumEligibleStay = paidNights + freeNights;
    if (minimumEligibleStay > 90) {
      return {
        ok: false,
        error: "Total offer cycle (paid + free nights) cannot exceed 90 nights.",
      };
    }
    freeNightConfig = {
      paidNights,
      freeNights,
      applicationMode,
      minimumEligibleStay,
      complimentaryNightSelection: "lowest_priced_eligible",
    };
    discountValue = freeNights;
  } else {
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return { ok: false, error: "Discount value must be greater than zero." };
    }

    if (discountType === "percentage") {
      if (discountValue >= 100) {
        return { ok: false, error: "Percentage discount must be less than 100%." };
      }
    } else {
      // Fixed amount discount must keep all eligible room rates strictly positive
      const minRoomPrice = Math.min(...targetRooms.map((r) => r.price));
      if (discountValue >= minRoomPrice) {
        return {
          ok: false,
          error: `Fixed discount (₹${discountValue}) must be less than the lowest eligible room rate (₹${minRoomPrice}).`,
        };
      }
    }
  }

  if (!isValidDateOnly(params.bookingStartDate) || !isValidDateOnly(params.bookingEndDate)) {
    return { ok: false, error: "Valid booking start and end dates are required." };
  }
  if (params.bookingEndDate < params.bookingStartDate) {
    return { ok: false, error: "Booking end date must be on or after booking start date." };
  }

  if (!isValidDateOnly(params.stayStartDate) || !isValidDateOnly(params.stayEndDate)) {
    return { ok: false, error: "Valid stay start and end dates are required." };
  }
  if (params.stayEndDate < params.stayStartDate) {
    return { ok: false, error: "Stay end date must be on or after stay start date." };
  }

  let minimumNights: number | null = null;
  if (params.minimumNights !== undefined && params.minimumNights !== null && params.minimumNights !== "") {
    const parsedMin = Number(params.minimumNights);
    if (!Number.isInteger(parsedMin) || parsedMin < 1 || parsedMin > 90) {
      return { ok: false, error: "Minimum stay must be a whole number between 1 and 90 nights." };
    }
    minimumNights = parsedMin;
  }

  if (freeNightConfig) {
    if (minimumNights !== null && minimumNights < freeNightConfig.minimumEligibleStay) {
      return {
        ok: false,
        error: `Minimum stay (${minimumNights}) cannot be less than the Free Night Offer cycle (${freeNightConfig.minimumEligibleStay} nights).`,
      };
    }
    minimumNights = Math.max(minimumNights ?? 0, freeNightConfig.minimumEligibleStay);
  }

  let maximumBookings: number | null = null;
  if (params.maximumBookings !== undefined && params.maximumBookings !== null && params.maximumBookings !== "") {
    const parsedMax = Number(params.maximumBookings);
    if (!Number.isInteger(parsedMax) || parsedMax < 1 || parsedMax > 100000) {
      return { ok: false, error: "Maximum deal bookings must be a positive whole number." };
    }
    maximumBookings = parsedMax;
  }

  const applicableDays: DealApplicableDays =
    params.applicableDays === "weekdays" || params.applicableDays === "weekends"
      ? params.applicableDays
      : "all";

  const description = typeof params.description === "string" ? params.description.trim().slice(0, 1000) : "";
  const additionalTerms = typeof params.additionalTerms === "string" ? params.additionalTerms.trim().slice(0, 1500) : "";

  return {
    ok: true,
    data: {
      title,
      roomScope,
      applicableRoomIds,
      discountType,
      discountValue: roundMoney(discountValue),
      discountUnit:
        discountType === "percentage"
          ? "percent"
          : discountType === "free_night"
            ? "free_night"
            : "per_room_per_night",
      freeNightConfig,
      bookingStartDate: params.bookingStartDate.trim(),
      bookingEndDate: params.bookingEndDate.trim(),
      bookingStartAt: istDateBoundaryToUtc(params.bookingStartDate.trim(), "start"),
      bookingEndAt: istDateBoundaryToUtc(params.bookingEndDate.trim(), "end"),
      stayStartDate: params.stayStartDate.trim(),
      stayEndDate: params.stayEndDate.trim(),
      minimumNights,
      applicableDays,
      maximumBookings,
      description,
      additionalTerms,
    },
  };
}

/**
 * Computes discount breakdown for a specific stay selection against a single deal.
 * Returns null if the deal is not eligible for this room / dates / stay length / usage limit.
 */
export function evaluateDealForStay(params: {
  deal: DealDocument;
  property: Record<string, any>;
  roomId: string;
  checkIn: string;
  checkOut: string;
  roomsCount: number;
  baseNightlyRate: number;
  now?: Date;
}): DealPriceBreakdown | null {
  const { deal, property, roomId, checkIn, checkOut, roomsCount, baseNightlyRate } = params;
  const now = params.now || new Date();

  const status = computeDealStatus(deal, now);
  if (status !== "active") return null;

  // Usage limit check
  if (
    deal.maximumBookings != null &&
    Number(deal.usedBookings || 0) >= Number(deal.maximumBookings)
  ) {
    return null;
  }

  // Room eligibility
  if (deal.roomScope === "selected") {
    const allowed = Array.isArray(deal.applicableRoomIds) ? deal.applicableRoomIds.map(String) : [];
    if (!allowed.includes(String(roomId))) return null;
  }

  // Build list of stay dates [checkIn, checkOut)
  const stayDates: string[] = [];
  const start = new Date(`${checkIn}T00:00:00.000Z`);
  const end = new Date(`${checkOut}T00:00:00.000Z`);
  for (let cur = new Date(start); cur < end; cur.setUTCDate(cur.getUTCDate() + 1)) {
    stayDates.push(cur.toISOString().slice(0, 10));
  }
  if (stayDates.length === 0) return null;

  // Minimum stay check
  if (deal.minimumNights != null && stayDates.length < deal.minimumNights) {
    return null;
  }

  const weekendDays = Array.isArray(property.weekendDays) ? property.weekendDays : undefined;

  if (deal.discountType === "free_night" && deal.freeNightConfig) {
    const { paidNights: cfgPaid, freeNights: cfgFree, applicationMode } = deal.freeNightConfig;
    const cycleLength = cfgPaid + cfgFree;
    if (cycleLength <= 0 || cfgPaid <= 0 || cfgFree <= 0) return null;

    const nightItems = stayDates.map((dateStr) => {
      const inStayRange = dateStr >= deal.stayStartDate && dateStr <= deal.stayEndDate;
      const dayMatches = doesDateMatchApplicableDays(dateStr, deal.applicableDays || "all", weekendDays);
      return {
        date: dateStr,
        rate: baseNightlyRate,
        eligible: inStayRange && dayMatches,
      };
    });

    // Identify consecutive eligible stay runs (partially eligible stays do not bridge non-eligible gaps)
    const runs: Array<Array<{ index: number; date: string; rate: number }>> = [];
    let currentRun: Array<{ index: number; date: string; rate: number }> = [];
    nightItems.forEach((item, index) => {
      if (item.eligible) {
        currentRun.push({ index, date: item.date, rate: item.rate });
      } else if (currentRun.length > 0) {
        runs.push(currentRun);
        currentRun = [];
      }
    });
    if (currentRun.length > 0) runs.push(currentRun);

    const freeIndices = new Set<number>();
    if (applicationMode === "once") {
      // Find first consecutive eligible run that completes at least 1 cycle
      const qualifyingRun = runs.find((run) => run.length >= cycleLength);
      if (qualifyingRun) {
        // Select the lowest-priced eligible nights deterministically (tie-breaker: earliest date)
        const sorted = [...qualifyingRun].sort((a, b) =>
          a.rate !== b.rate ? a.rate - b.rate : a.date.localeCompare(b.date),
        );
        sorted.slice(0, cfgFree).forEach((n) => freeIndices.add(n.index));
      }
    } else {
      // Repeat for every complete eligible stay cycle within each consecutive run
      for (const run of runs) {
        const cycles = Math.floor(run.length / cycleLength);
        if (cycles <= 0) continue;
        const freeCountForRun = cycles * cfgFree;
        const sorted = [...run].sort((a, b) =>
          a.rate !== b.rate ? a.rate - b.rate : a.date.localeCompare(b.date),
        );
        sorted.slice(0, freeCountForRun).forEach((n) => freeIndices.add(n.index));
      }
    }

    if (freeIndices.size === 0) return null;

    let originalAccommodation = 0;
    let totalDiscount = 0;
    const complimentaryDates: string[] = [];
    const nightlyBreakdown: NightlyDealBreakdownItem[] = [];

    nightItems.forEach((item, index) => {
      const nightSubtotal = roundMoney(item.rate * roomsCount);
      originalAccommodation = roundMoney(originalAccommodation + nightSubtotal);
      const isFree = freeIndices.has(index);
      const nightDiscount = isFree ? nightSubtotal : 0;
      if (isFree) {
        complimentaryDates.push(item.date);
        totalDiscount = roundMoney(totalDiscount + nightDiscount);
      }
      nightlyBreakdown.push({
        date: item.date,
        rate: item.rate,
        isFree,
        discount: nightDiscount,
      });
    });

    const discountedAccommodation = roundMoney(Math.max(0, originalAccommodation - totalDiscount));
    const actualDiscount = roundMoney(originalAccommodation - discountedAccommodation);
    const appliedFreeNights = complimentaryDates.length;
    const appliedPaidNights = stayDates.length - appliedFreeNights;

    return {
      dealId: String(deal._id),
      dealVersion: Number(deal.version || 1),
      title: deal.title,
      discountType: deal.discountType,
      discountValue: deal.discountValue,
      discountUnit: "free_night",
      freeNightConfig: deal.freeNightConfig,
      paidNights: appliedPaidNights,
      freeNights: appliedFreeNights,
      complimentaryDates,
      nightlyBreakdown,
      originalAccommodation,
      discountAmount: actualDiscount,
      discountedAccommodation,
      eligibleNights: stayDates.length,
      totalNights: stayDates.length,
      perNightSavings: roundMoney(actualDiscount / (appliedFreeNights * roomsCount)),
      bookingEndDate: deal.bookingEndDate,
      stayStartDate: deal.stayStartDate,
      stayEndDate: deal.stayEndDate,
      minimumNights: deal.minimumNights ?? deal.freeNightConfig.minimumEligibleStay,
      applicableDays: deal.applicableDays || "all",
      additionalTerms: deal.additionalTerms || "",
    };
  }

  let originalAccommodation = 0;
  let totalDiscount = 0;
  let eligibleNights = 0;

  for (const dateStr of stayDates) {
    const nightRoomRate = baseNightlyRate;
    const nightSubtotal = roundMoney(nightRoomRate * roomsCount);
    originalAccommodation = roundMoney(originalAccommodation + nightSubtotal);

    const inStayRange = dateStr >= deal.stayStartDate && dateStr <= deal.stayEndDate;
    const dayMatches = doesDateMatchApplicableDays(dateStr, deal.applicableDays || "all", weekendDays);

    if (inStayRange && dayMatches) {
      const { savings } = calculateDiscountedNightRate(
        nightRoomRate,
        deal.discountType,
        deal.discountValue,
      );
      if (savings > 0) {
        eligibleNights++;
        totalDiscount = roundMoney(totalDiscount + roundMoney(savings * roomsCount));
      }
    }
  }

  if (eligibleNights === 0 || totalDiscount <= 0) {
    return null;
  }

  const discountedAccommodation = roundMoney(Math.max(1, originalAccommodation - totalDiscount));
  const actualDiscount = roundMoney(originalAccommodation - discountedAccommodation);

  return {
    dealId: String(deal._id),
    dealVersion: Number(deal.version || 1),
    title: deal.title,
    discountType: deal.discountType,
    discountValue: deal.discountValue,
    discountUnit: deal.discountUnit || (deal.discountType === "percentage" ? "percent" : "per_room_per_night"),
    originalAccommodation,
    discountAmount: actualDiscount,
    discountedAccommodation,
    eligibleNights,
    totalNights: stayDates.length,
    perNightSavings: roundMoney(actualDiscount / (eligibleNights * roomsCount)),
    bookingEndDate: deal.bookingEndDate,
    stayStartDate: deal.stayStartDate,
    stayEndDate: deal.stayEndDate,
    minimumNights: deal.minimumNights ?? null,
    applicableDays: deal.applicableDays || "all",
    additionalTerms: deal.additionalTerms || "",
  };
}

/**
 * Deterministic selection: picks the single eligible deal that yields the lowest accommodation price.
 */
export async function findBestDealForStay(
  db: Db,
  params: {
    property: Record<string, any>;
    propertySource: string;
    roomId: string;
    checkIn: string;
    checkOut: string;
    roomsCount: number;
    baseNightlyRate: number;
    now?: Date;
  },
): Promise<DealPriceBreakdown | null> {
  const now = params.now || new Date();
  if (!isPropertyApprovedAndLive(params.property, params.propertySource)) {
    return null;
  }

  const propertyIdStr = String(params.property._id);
  const propertyObjectId = ObjectId.isValid(propertyIdStr) ? new ObjectId(propertyIdStr) : null;

  const deals = await db
    .collection<DealDocument>(DEALS_COLLECTION)
    .find({
      $or: [
        { propertyId: propertyIdStr },
        ...(propertyObjectId ? [{ propertyId: propertyObjectId }] : []),
      ],
      publicationStatus: "published",
      approvalStatus: "approved",
      adminDisabled: { $ne: true },
      bookingStartAt: { $lte: now },
      bookingEndAt: { $gte: now },
    })
    .toArray();

  let best: DealPriceBreakdown | null = null;
  for (const deal of deals) {
    const breakdown = evaluateDealForStay({
      deal,
      property: params.property,
      roomId: params.roomId,
      checkIn: params.checkIn,
      checkOut: params.checkOut,
      roomsCount: params.roomsCount,
      baseNightlyRate: params.baseNightlyRate,
      now,
    });
    if (!breakdown) continue;
    if (!best || breakdown.discountedAccommodation < best.discountedAccommodation) {
      best = breakdown;
    }
  }

  return best;
}

/**
 * Atomically reserves 1 usage slot on a deal when creating a pending booking.
 * Returns true if reserved (or deal has no usage limit), false if limit reached.
 */
export async function reserveDealUsageSlot(db: Db, dealId: string): Promise<boolean> {
  if (!ObjectId.isValid(dealId)) return false;
  const dealObjectId = new ObjectId(dealId);

  const deal = await db.collection<DealDocument>(DEALS_COLLECTION).findOne({ _id: dealObjectId });
  if (!deal) return false;

  if (deal.maximumBookings == null) {
    await db
      .collection(DEALS_COLLECTION)
      .updateOne({ _id: dealObjectId }, { $inc: { usedBookings: 1 }, $set: { updatedAt: new Date() } });
    return true;
  }

  const result = await db.collection(DEALS_COLLECTION).findOneAndUpdate(
    {
      _id: dealObjectId,
      $expr: { $lt: [{ $ifNull: ["$usedBookings", 0] }, "$maximumBookings"] },
    },
    { $inc: { usedBookings: 1 }, $set: { updatedAt: new Date() } },
    { returnDocument: "after" },
  );

  return Boolean(result);
}

/**
 * Releases 1 usage slot if a pending booking is cancelled or expired before payment.
 */
export async function releaseDealUsageSlot(db: Db, dealId: string): Promise<void> {
  if (!ObjectId.isValid(dealId)) return;
  await db.collection(DEALS_COLLECTION).updateOne(
    { _id: new ObjectId(dealId), usedBookings: { $gt: 0 } },
    { $inc: { usedBookings: -1 }, $set: { updatedAt: new Date() } },
  );
}

/**
 * Invalidates public deal & listing caches whenever a deal is mutated.
 */
export async function revalidatePublicDealsCaches(propertyId?: string, propertyType?: string): Promise<void> {
  try {
    const { revalidatePath } = await import("next/cache");
    revalidatePath("/deals");
    revalidatePath("/hotels");
    revalidatePath("/homestays");
    if (propertyId) {
      if (propertyType === "homestay") {
        revalidatePath(`/homestays/${propertyId}`);
      } else {
        revalidatePath(`/hotels/${propertyId}`);
      }
    }
  } catch {
    // Safe fallback outside Next.js request context (e.g., unit tests)
  }
}

/**
 * Computes summary deal info for a property card (best active deal without date-specific stay filter).
 */
export function pickBestPublicDealForPropertyCard(
  deals: DealDocument[],
  property: Record<string, any>,
  now: Date = new Date(),
): {
  dealId: string;
  title: string;
  discountType: DealDiscountType;
  discountValue: number;
  originalPrice: number;
  discountedPrice: number;
  savingsAmount: number;
  badgeText: string;
  bookingEndDate: string;
  minimumNights: number | null;
  applicableDays: DealApplicableDays;
} | null {
  const rooms = getPropertyRooms(property);
  if (rooms.length === 0) return null;

  let bestCard: any = null;

  for (const deal of deals) {
    if (computeDealStatus(deal, now) !== "active") continue;
    if (deal.maximumBookings != null && Number(deal.usedBookings || 0) >= Number(deal.maximumBookings)) {
      continue;
    }

    const eligibleRooms =
      deal.roomScope === "selected"
        ? rooms.filter((r) => (deal.applicableRoomIds || []).map(String).includes(r.id))
        : rooms;

    if (eligibleRooms.length === 0) continue;

    // Pick lowest-priced eligible room for "starting from" truthful representation
    const baseRoom = eligibleRooms.reduce((min, r) => (r.price < min.price ? r : min), eligibleRooms[0]);

    if (deal.discountType === "free_night" && deal.freeNightConfig) {
      const { paidNights, freeNights, minimumEligibleStay } = deal.freeNightConfig;
      const originalCyclePrice = roundMoney(baseRoom.price * minimumEligibleStay);
      const discountedCyclePrice = roundMoney(baseRoom.price * paidNights);
      const cycleSavings = roundMoney(baseRoom.price * freeNights);
      const badgeText = `${freeNights} ${freeNights === 1 ? "NIGHT" : "NIGHTS"} FREE`;
      const effectiveNightly = roundMoney(discountedCyclePrice / minimumEligibleStay);

      if (!bestCard || effectiveNightly < bestCard.effectiveNightly) {
        bestCard = {
          dealId: String(deal._id),
          title: deal.title,
          discountType: deal.discountType,
          discountValue: deal.discountValue,
          freeNightConfig: deal.freeNightConfig,
          originalPrice: baseRoom.price,
          discountedPrice: effectiveNightly,
          savingsAmount: cycleSavings,
          originalCyclePrice,
          discountedCyclePrice,
          effectiveNightly,
          badgeText,
          bookingEndDate: deal.bookingEndDate,
          minimumNights: deal.minimumNights ?? minimumEligibleStay,
          applicableDays: deal.applicableDays || "all",
        };
      }
      continue;
    }

    const { discountedRate, savings } = calculateDiscountedNightRate(
      baseRoom.price,
      deal.discountType,
      deal.discountValue,
    );
    if (savings <= 0) continue;

    const badgeText =
      deal.discountType === "percentage"
        ? `${Math.round(deal.discountValue)}% OFF`
        : `₹${Math.round(deal.discountValue).toLocaleString("en-IN")} OFF`;

    if (!bestCard || discountedRate < (bestCard.effectiveNightly ?? bestCard.discountedPrice)) {
      bestCard = {
        dealId: String(deal._id),
        title: deal.title,
        discountType: deal.discountType,
        discountValue: deal.discountValue,
        freeNightConfig: null,
        originalPrice: baseRoom.price,
        discountedPrice: discountedRate,
        savingsAmount: savings,
        effectiveNightly: discountedRate,
        badgeText,
        bookingEndDate: deal.bookingEndDate,
        minimumNights: deal.minimumNights ?? null,
        applicableDays: deal.applicableDays || "all",
      };
    }
  }

  return bestCard;
}

/**
 * Queries active eligible deals for a list of properties and attaches
 * `activeDeal` (best card summary) and `activeDeals` (full active deal list).
 */
export async function attachActiveDealsToProperties<T extends Record<string, any>>(
  db: Db,
  properties: T[],
  now: Date = new Date(),
): Promise<Array<T & { activeDeal: ReturnType<typeof pickBestPublicDealForPropertyCard>; activeDeals: any[] }>> {
  if (properties.length === 0) return [];
  const todayIst = getTodayIstDateString(now);
  const propIds = properties.map((p) => String(p._id));
  const propObjectIds = propIds.filter((id) => ObjectId.isValid(id)).map((id) => new ObjectId(id));

  const rawDeals = await db
    .collection<DealDocument>(DEALS_COLLECTION)
    .find({
      $or: [
        { propertyId: { $in: propIds } },
        ...(propObjectIds.length > 0 ? [{ propertyId: { $in: propObjectIds } }] : []),
      ],
      publicationStatus: "published",
      approvalStatus: "approved",
      adminDisabled: { $ne: true },
      bookingStartAt: { $lte: now },
      bookingEndAt: { $gte: now },
      stayEndDate: { $gte: todayIst },
    })
    .toArray();

  const dealsByProp = new Map<string, DealDocument[]>();
  for (const d of rawDeals) {
    if (computeDealStatus(d, now) !== "active") continue;
    if (d.maximumBookings != null && Number(d.usedBookings || 0) >= Number(d.maximumBookings)) continue;
    const key = String(d.propertyId);
    const list = dealsByProp.get(key) || [];
    list.push(d);
    dealsByProp.set(key, list);
  }

  return properties.map((prop) => {
    const propDeals = dealsByProp.get(String(prop._id)) || [];
    const activeDeal = pickBestPublicDealForPropertyCard(propDeals, prop, now);
    const serializedDeals = propDeals.map((d) => ({
      _id: String(d._id),
      title: d.title,
      description: d.description || "",
      additionalTerms: d.additionalTerms || "",
      roomScope: d.roomScope,
      applicableRoomIds: (d.applicableRoomIds || []).map(String),
      discountType: d.discountType,
      discountValue: d.discountValue,
      discountUnit: d.discountUnit,
      freeNightConfig: d.freeNightConfig || null,
      bookingStartDate: d.bookingStartDate,
      bookingEndDate: d.bookingEndDate,
      stayStartDate: d.stayStartDate,
      stayEndDate: d.stayEndDate,
      minimumNights: d.minimumNights ?? null,
      applicableDays: d.applicableDays || "all",
    }));
    return {
      ...prop,
      activeDeal,
      activeDeals: serializedDeals,
    };
  });
}
