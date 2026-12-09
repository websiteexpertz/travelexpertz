/**
 * Accommodation tax engine tests — covers the spec boundary table,
 * multi-room, multi-night, variable nightly rates, mixed categories,
 * merging and invalid inputs.
 * Run: node scripts/test-accommodation-tax.mjs
 */
import {
  getTaxSlabForRoomPrice,
  calculateAccommodationTax,
  calculateTaxForRoomCategory,
  calculateTaxForVariableNightlyPrices,
  calculateTaxForMultipleRoomCategories,
  mergeTaxBreakdowns,
  roundMoney,
  validateTaxCalculationInputs,
  ACCOMMODATION_TAX_CONFIG_VERSION,
} from "../lib/services/accommodation-tax.ts";

let passed = 0;
let failed = 0;
const failures = [];

function check(name, actual, expected) {
  const ok =
    typeof expected === "number"
      ? Math.abs(Number(actual) - expected) < 0.005
      : actual === expected;
  if (ok) {
    passed++;
  } else {
    failed++;
    failures.push(`${name}: expected ${expected}, got ${actual}`);
  }
}

function section(title) {
  console.log(`\n== ${title} ==`);
}

// ---------------------------------------------------------------- slabs
section("Tax slab boundaries");
const slabCases = [
  [0, 5], [500, 5], [999, 5], [1000, 5],
  [1000.01, 12], [1001, 12], [7499, 12], [7499.99, 12],
  [7500, 18], [7501, 18], [10000, 18],
];
for (const [price, rate] of slabCases) {
  check(`slab(${price})`, getTaxSlabForRoomPrice(price).rate, rate);
}

// ------------------------------------------------- spec mandatory table
section("Spec mandatory tax table (1 room x 1 night)");
const specTable = [
  [500, 5, 25, 525],
  [999, 5, 49.95, 1048.95],
  [1000, 5, 50, 1050],
  [1001, 12, 120.12, 1121.12],
  [2500, 12, 300, 2800],
  [5000, 12, 600, 5600],
  [7499, 12, 899.88, 8398.88],
  [7500, 18, 1350, 8850],
  [10000, 18, 1800, 11800],
];
for (const [price, rate, tax, total] of specTable) {
  const breakdown = calculateTaxForRoomCategory(price, 1, 1);
  check(`tax(${price})`, breakdown.totalTax, tax);
  check(`total(${price})`, roundMoney(price + breakdown.totalTax), total);
  check(`rate(${price})`, breakdown.components[0]?.rate, rate);
}

// ------------------------------------------------------- multi-room spec
section("Multi-room spec example (₹2,500 x 2 rooms x 3 nights)");
{
  const price = 2500, nights = 3, rooms = 2;
  const base = price * nights * rooms; // 15000
  const tax = calculateTaxForRoomCategory(price, nights, rooms).totalTax; // 1800
  check("base", base, 15000);
  check("tax", tax, 1800);
  check("payable", roundMoney(base + tax), 16800);
}

// ------------------------------------------------------- mixed categories
section("Mixed room categories spec example");
{
  const breakdown = calculateTaxForMultipleRoomCategories([
    { pricePerNight: 1000, nights: 1, roomCount: 1 }, // 5% -> 50
    { pricePerNight: 5000, nights: 1, roomCount: 1 }, // 12% -> 600
    { pricePerNight: 8000, nights: 1, roomCount: 1 }, // 18% -> 1440
  ]);
  check("mixed totalTax", breakdown.totalTax, 2090);
  check("mixed components", breakdown.components.length, 3);
  check("base", 14000, 14000);
  check("payable", 14000 + breakdown.totalTax, 16090);
}

// ------------------------------------------------- variable nightly rates
section("Variable nightly prices");
{
  // Two nights: ₹900 (5%) and ₹8,000 (18%), 1 room
  const breakdown = calculateTaxForVariableNightlyPrices([900, 8000], 1);
  check("var totalTax", breakdown.totalTax, 45 + 1440);
  check("var components", breakdown.components.length, 2);
}

// --------------------------------------------- merge across room charges
section("mergeTaxBreakdowns");
{
  const merged = mergeTaxBreakdowns([
    calculateTaxForRoomCategory(1000, 1, 1), // 5% on 1000 -> 50
    calculateTaxForRoomCategory(5000, 1, 1), // 12% on 5000 -> 600
    calculateTaxForRoomCategory(1200, 2, 1), // 12% on 2400 -> 288
  ]);
  check("merge totalTax", merged.totalTax, 938);
  check("merge component count", merged.components.length, 2);
  const c12 = merged.components.find((c) => c.rate === 12);
  check("merge 12% taxable", c12?.taxableAmount, 7400);
  check("merge 12% tax", c12?.taxAmount, 888);
}

// ------------------------------------------------------------- rounding
section("Rounding / precision");
check("roundMoney(49.945)", roundMoney(49.945), 49.95);
check("roundMoney(0.1+0.2)", roundMoney(0.1 + 0.2), 0.3);
check("roundMoney(NaN)", roundMoney(NaN), 0);

// ------------------------------------------------------------- validation
section("Input validation");
check("valid basic", validateTaxCalculationInputs(2500, 2, 1).valid, true);
check("invalid price", validateTaxCalculationInputs(-5, 2, 1).valid, false);
check("invalid nights 0", validateTaxCalculationInputs(2500, 0, 1).valid, false);
check("invalid nights frac", validateTaxCalculationInputs(2500, 1.5, 1).valid, false);
check("invalid rooms 0", validateTaxCalculationInputs(2500, 2, 0).valid, false);
check("invalid empty array", validateTaxCalculationInputs([], 2, 1).valid, false);
check("invalid array neg", validateTaxCalculationInputs([100, -1], 2, 1).valid, false);

// graceful zero on bad category input
{
  const b = calculateTaxForRoomCategory(-100, 2, 1);
  check("negative price -> zero tax", b.totalTax, 0);
}

// config version present
check("config version", ACCOMMODATION_TAX_CONFIG_VERSION, "accommodation-tax-slabs-v1");

// ---------------------------------------------------------------- report
console.log(`\n${passed} passed, ${failed} failed`);
if (failures.length) {
  console.log("Failures:");
  failures.forEach((f) => console.log(" - " + f));
  process.exit(1);
}
