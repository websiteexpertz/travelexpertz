/**
 * Centralized accommodation tax calculation engine for Hotels and Homestays.
 *
 * Custom tax slabs (business-specified):
 * - ₹0 to ₹1,000: 5%
 * - Above ₹1,000 and below ₹7,500: 12%
 * - ₹7,500 and above: 18%
 *
 * Tax is calculated per room per night, NOT on the total booking amount.
 * For multiple room categories or variable nightly prices, each component
 * is evaluated separately and then aggregated.
 */

export interface TaxSlab {
  rate: number; // Percentage (5, 12, 18)
  label: string; // e.g., "5%", "12%", "18%"
}

/**
 * Version tag stored on every booking pricing snapshot so historical bookings
 * remain reproducible even if the slab configuration changes later.
 */
export const ACCOMMODATION_TAX_CONFIG_VERSION = "accommodation-tax-slabs-v1";

export interface TaxComponent {
  rate: number; // Percentage used
  label: string; // e.g., "Accommodation Tax (12%)"
  taxableAmount: number; // Amount this tax was applied to
  taxAmount: number; // Calculated tax for this component
}

export interface TaxBreakdown {
  totalTax: number;
  components: TaxComponent[];
}

export interface RoomNightPricing {
  pricePerNight: number;
  nights: number;
  roomCount: number;
}

/**
 * Determine the applicable tax slab based on individual room price per night.
 *
 * Boundary conditions:
 * - ₹999 = 5%
 * - ₹1,000 = 5%
 * - ₹1,000.01 = 12%
 * - ₹7,499.99 = 12%
 * - ₹7,500 = 18%
 */
export function getTaxSlabForRoomPrice(pricePerNight: number): TaxSlab {
  if (pricePerNight <= 1000) {
    return { rate: 5, label: "5%" };
  }
  if (pricePerNight < 7500) {
    return { rate: 12, label: "12%" };
  }
  return { rate: 18, label: "18%" };
}

/**
 * Calculate tax for a single room category with consistent nightly pricing.
 *
 * @param pricePerNight - Price of one room for one night
 * @param nights - Number of nights
 * @param roomCount - Number of rooms of this category
 * @returns Tax breakdown for this room category
 */
export function calculateTaxForRoomCategory(
  pricePerNight: number,
  nights: number,
  roomCount: number,
): TaxBreakdown {
  if (pricePerNight < 0 || nights < 1 || roomCount < 1) {
    return { totalTax: 0, components: [] };
  }

  const slab = getTaxSlabForRoomPrice(pricePerNight);
  const taxableAmount = roundMoney(pricePerNight * nights * roomCount);
  const taxAmount = roundMoney((taxableAmount * slab.rate) / 100);

  return {
    totalTax: taxAmount,
    components: [
      {
        rate: slab.rate,
        label: `Accommodation Tax (${slab.label})`,
        taxableAmount,
        taxAmount,
      },
    ],
  };
}

/**
 * Calculate tax for variable nightly prices (same room, different rates per night).
 *
 * @param nightlyPrices - Array of prices for each night
 * @param roomCount - Number of rooms
 * @returns Tax breakdown with potentially multiple tax components
 */
export function calculateTaxForVariableNightlyPrices(
  nightlyPrices: number[],
  roomCount: number,
): TaxBreakdown {
  if (nightlyPrices.length === 0 || roomCount < 1) {
    return { totalTax: 0, components: [] };
  }

  const slabGroups = new Map<number, { taxableAmount: number; count: number }>();

  for (const price of nightlyPrices) {
    if (price < 0) continue;
    const slab = getTaxSlabForRoomPrice(price);
    const group = slabGroups.get(slab.rate) || { taxableAmount: 0, count: 0 };
    group.taxableAmount += price * roomCount;
    group.count += 1;
    slabGroups.set(slab.rate, group);
  }

  const components: TaxComponent[] = [];
  let totalTax = 0;

  for (const [rate, group] of slabGroups) {
    const slab = getTaxSlabForRoomPrice(rate === 5 ? 500 : rate === 12 ? 2500 : 8000);
    const taxableAmount = roundMoney(group.taxableAmount);
    const taxAmount = roundMoney((taxableAmount * rate) / 100);
    totalTax += taxAmount;
    components.push({
      rate,
      label: `Accommodation Tax (${slab.label})`,
      taxableAmount,
      taxAmount,
    });
  }

  return { totalTax: roundMoney(totalTax), components };
}

/**
 * Calculate tax for multiple room categories (potentially different rates).
 *
 * @param roomCategories - Array of room category pricing info
 * @returns Aggregated tax breakdown across all room categories
 */
export function calculateTaxForMultipleRoomCategories(
  roomCategories: RoomNightPricing[],
): TaxBreakdown {
  if (roomCategories.length === 0) {
    return { totalTax: 0, components: [] };
  }

  const slabGroups = new Map<number, { taxableAmount: number }>();

  for (const category of roomCategories) {
    if (category.pricePerNight < 0 || category.nights < 1 || category.roomCount < 1) {
      continue;
    }
    const slab = getTaxSlabForRoomPrice(category.pricePerNight);
    const taxableAmount = category.pricePerNight * category.nights * category.roomCount;
    const group = slabGroups.get(slab.rate) || { taxableAmount: 0 };
    group.taxableAmount += taxableAmount;
    slabGroups.set(slab.rate, group);
  }

  const components: TaxComponent[] = [];
  let totalTax = 0;

  for (const [rate, group] of slabGroups) {
    const slab = getTaxSlabForRoomPrice(rate === 5 ? 500 : rate === 12 ? 2500 : 8000);
    const taxableAmount = roundMoney(group.taxableAmount);
    const taxAmount = roundMoney((taxableAmount * rate) / 100);
    totalTax += taxAmount;
    components.push({
      rate,
      label: `Accommodation Tax (${slab.label})`,
      taxableAmount,
      taxAmount,
    });
  }

  return { totalTax: roundMoney(totalTax), components };
}

/**
 * Main entry point: calculate accommodation tax based on room pricing.
 *
 * This function handles all scenarios:
 * - Single room category with consistent pricing
 * - Multiple room categories
 * - Variable nightly prices (if provided)
 *
 * @param pricePerNight - Base room price per night (or array for variable pricing)
 * @param nights - Number of nights
 * @param roomCount - Number of rooms
 * @param variableNightlyPrices - Optional array of nightly prices for dynamic pricing
 * @returns Complete tax breakdown
 */
export function calculateAccommodationTax(
  pricePerNight: number | number[],
  nights: number,
  roomCount: number,
  variableNightlyPrices?: number[],
): TaxBreakdown {
  // If variable nightly prices are provided, use those
  if (variableNightlyPrices && Array.isArray(variableNightlyPrices) && variableNightlyPrices.length > 0) {
    return calculateTaxForVariableNightlyPrices(variableNightlyPrices, roomCount);
  }

  // If pricePerNight is an array (variable pricing shorthand), use that
  if (Array.isArray(pricePerNight)) {
    return calculateTaxForVariableNightlyPrices(pricePerNight, roomCount);
  }

  // Standard case: single room category with consistent pricing
  return calculateTaxForRoomCategory(pricePerNight, nights, roomCount);
}

/**
 * Merge multiple tax breakdowns (e.g., across room categories) into a single
 * breakdown with one component per distinct tax rate.
 */
export function mergeTaxBreakdowns(breakdowns: TaxBreakdown[]): TaxBreakdown {
  const byRate = new Map<number, TaxComponent>();
  let totalTax = 0;
  for (const breakdown of breakdowns) {
    for (const component of breakdown.components) {
      const existing = byRate.get(component.rate);
      if (existing) {
        existing.taxableAmount = roundMoney(existing.taxableAmount + component.taxableAmount);
        existing.taxAmount = roundMoney(existing.taxAmount + component.taxAmount);
      } else {
        byRate.set(component.rate, { ...component });
      }
      totalTax = roundMoney(totalTax + component.taxAmount);
    }
  }
  return {
    totalTax: roundMoney(totalTax),
    components: [...byRate.values()].sort((a, b) => a.rate - b.rate),
  };
}

/**
 * Round monetary values to 2 decimal places using integer arithmetic.
 * Prevents floating-point precision errors (e.g., 0.1 + 0.2 !== 0.3).
 */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

/**
 * Validate pricing inputs for tax calculation.
 */
export function validateTaxCalculationInputs(
  pricePerNight: number | number[],
  nights: number,
  roomCount: number,
): { valid: boolean; error?: string } {
  if (Array.isArray(pricePerNight)) {
    if (pricePerNight.length === 0) {
      return { valid: false, error: "Nightly prices array cannot be empty" };
    }
    if (pricePerNight.some((p) => !Number.isFinite(p) || p < 0)) {
      return { valid: false, error: "All nightly prices must be non-negative numbers" };
    }
  } else {
    if (!Number.isFinite(pricePerNight) || pricePerNight < 0) {
      return { valid: false, error: "Room price per night must be a non-negative number" };
    }
  }

  if (!Number.isInteger(nights) || nights < 1) {
    return { valid: false, error: "Number of nights must be a positive integer" };
  }

  if (!Number.isInteger(roomCount) || roomCount < 1) {
    return { valid: false, error: "Number of rooms must be a positive integer" };
  }

  return { valid: true };
}
