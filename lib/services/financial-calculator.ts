/* eslint-disable @typescript-eslint/no-explicit-any */
/**
 * Authoritative Shared Financial Calculator for Yatra Expertz Owner Portal.
 * Eliminates formula assumptions (such as Math.max(0, ...)) that conceal overpayments
 * or incorrectly offset refunds against gross earnings.
 *
 * NOTE: This file intentionally uses `any` types because it handles raw MongoDB
 * documents of unknown shape (bookings, settlements, properties). The `any` casts
 * are unavoidable and are suppressed file-wide by the eslint-disable above.
 */

export interface BookingFinancials {
  bookingId: string;
  bookingReference: string;
  grossBookingValue: number;
  adjustedPayableAmount: number;
  onlineReceived: number;
  propertyReceived: number;
  grossTotalReceived: number;
  refundedAmount: number;
  refundAmount?: number;
  netTotalReceived: number;
  outstandingBalance: number;
  overpayment: number;
  hasDiscrepancy: boolean;
  discrepancyReason: string | null;
  platformCommission: number;
  taxAmount: number;
  netOwnerEarnings: number;
  platformHeldFunds: number;
  pendingCommissionPayableToPlatform: number;
  paymentOption: "full" | "commission" | "pay_at_property";
  paymentStatus: "paid" | "partially_paid" | "unpaid" | "refunded" | "partially_refunded" | "failed" | "pending";
  stayStatus: string;
  bookingStatus: string;
  isEligibleForEarnings: boolean;
}

export interface FinancialKPIMetrics {
  grossBookingValue: number;
  grossPaymentsCollected: number;
  refunds: number;
  netPaymentsCollected: number;
  onlinePayments: number;
  propertyPayments: number;
  platformDeductions: number;
  netOwnerEarnings: number;
  amountSettled: number;
  pendingSettlements: number;
  outstandingGuestBalances: number;
  totalOverpayments: number;
  reconciliationDiscrepancies: number;
}

export interface RevenueChartPoint {
  key: string;
  label: string;
  collectedPayments: number;
  collected: number;
  netOwnerEarnings: number;
  grossBookingValue: number;
  bookingsCount: number;
}

export interface PropertyRevenueBreakdown {
  propertyId: string;
  propertyName: string;
  propertyType: string;
  totalBookings: number;
  bookingsCount?: number;
  grossBookingValue: number;
  grossRevenue?: number;
  paymentsCollected: number;
  platformCommission?: number;
  netOwnerEarnings: number;
  directCollected?: number;
  onlineCollected?: number;
  outstandingBalance?: number;
  amountSettled: number;
  pendingSettlements: number;
}

/**
 * Calculates authoritative financial breakdown for a single booking document.
 */
export function calculateBookingFinancials(b: any, commissionRateOverride?: number): BookingFinancials {
  const bookingId = String(b._id || "");
  const bookingReference = b.bookingReference || `YE-${bookingId.slice(-6).toUpperCase()}`;

  // 1. Authoritative Gross Historical Amounts (Never re-derived from room price)
  const grossBookingValue = Number(
    b.pricing?.totalPrice ?? b.totalPrice ?? b.totalAmount ?? 0
  );
  const taxAmount = Number(b.pricing?.taxAmount ?? b.pricing?.taxes ?? b.taxAmount ?? b.taxes ?? 0);

  // Platform commission calculation:
  let platformFee = 0;
  if (b.pricing?.platformFee !== undefined && b.pricing?.platformFee !== null) {
    platformFee = Number(b.pricing.platformFee);
  } else if (b.platformFee !== undefined && b.platformFee !== null) {
    platformFee = Number(b.platformFee);
  } else if (commissionRateOverride !== undefined) {
    platformFee = Math.round((grossBookingValue * commissionRateOverride) / 100);
  } else if (b.commissionRate !== undefined && b.commissionRate !== null) {
    platformFee = Math.round((grossBookingValue * Number(b.commissionRate)) / 100);
  }

  const bookingStatus = (b.bookingStatus || "pending").toLowerCase();
  const stayStatus = (b.stayStatus || "NOT_CHECKED_IN").toUpperCase();
  const isCancelled = bookingStatus === "cancelled" || bookingStatus === "rejected";

  // 2. Adjusted Payable Amount based on lifecycle status
  let adjustedPayableAmount = grossBookingValue;
  if (isCancelled) {
    adjustedPayableAmount = Number(b.cancellationFee ?? 0);
  }

  // 3. Payments Collected Breakdown
  let onlineReceived = 0;
  if (Array.isArray(b.cashfreePayments) && b.cashfreePayments.length > 0) {
    onlineReceived = b.cashfreePayments.reduce(
      (sum: number, p: any) =>
        sum + (p.status === "SUCCESS" || p.status === "PAID" || p.paymentStatus === "SUCCESS" ? Number(p.amount || 0) : 0),
      0
    );
  } else if (b.amountPaid !== undefined && b.amountPaid !== null) {
    onlineReceived = Number(b.amountPaid);
  } else if (b.paidAmount !== undefined && b.paidAmount !== null) {
    onlineReceived = Number(b.paidAmount);
  } else if (b.paymentStatus === "paid" || b.paymentStatus === "completed") {
    onlineReceived = grossBookingValue;
  }

  let propertyReceived = 0;
  if (Array.isArray(b.propertyPayments) && b.propertyPayments.length > 0) {
    propertyReceived = b.propertyPayments.reduce(
      (sum: number, p: any) => sum + Number(p.amount || 0),
      0
    );
  } else if (Array.isArray(b.paymentsRecordedAtProperty) && b.paymentsRecordedAtProperty.length > 0) {
    propertyReceived = b.paymentsRecordedAtProperty.reduce(
      (sum: number, p: any) => sum + Number(p.amount || 0),
      0
    );
  } else if (b.paidAtPropertyAmount !== undefined && b.paidAtPropertyAmount !== null) {
    propertyReceived = Number(b.paidAtPropertyAmount);
  }

  let refundedAmount = 0;
  if (Array.isArray(b.refunds) && b.refunds.length > 0) {
    refundedAmount = b.refunds.reduce(
      (sum: number, r: any) => sum + Number(r.amount || 0),
      0
    );
  } else if (b.refundAmount !== undefined && b.refundAmount !== null) {
    refundedAmount = Number(b.refundAmount);
  }

  const grossTotalReceived = onlineReceived + propertyReceived;
  const netTotalReceived = grossTotalReceived - refundedAmount;

  // 4. Guest Outstanding Balance vs Overpayment
  let outstandingBalance = 0;
  let overpayment = 0;
  let hasDiscrepancy = false;
  let discrepancyReason: string | null = null;

  if (refundedAmount > grossTotalReceived) {
    hasDiscrepancy = true;
    discrepancyReason = `Refunded amount (${refundedAmount}) exceeds total payments collected (${grossTotalReceived})`;
  }

  const netDifference = adjustedPayableAmount - netTotalReceived;
  if (netDifference > 0) {
    outstandingBalance = netDifference;
  } else if (netDifference < 0) {
    overpayment = Math.abs(netDifference);
  }

  // 5. Platform Commission & Net Owner Earnings
  const isEligibleForEarnings = !isCancelled;

  const platformCommission = isEligibleForEarnings ? platformFee : 0;
  const netOwnerEarnings = isEligibleForEarnings ? Math.max(0, adjustedPayableAmount - platformCommission) : 0;

  // 6. Platform-Held Funds (Eligible for Platform Settlement Transfer to Owner)
  const paymentOption =
    b.paymentOption === "commission"
      ? "commission"
      : b.paymentOption === "pay_at_hotel" || b.paymentOption === "pay_at_property"
      ? "pay_at_property"
      : "full";

  let platformHeldFunds = 0;
  let pendingCommissionPayableToPlatform = 0;

  if (isEligibleForEarnings) {
    if (paymentOption === "full") {
      platformHeldFunds = Math.max(0, onlineReceived - platformCommission - refundedAmount);
    } else if (paymentOption === "commission") {
      // Platform only held commission; owner collected accommodation at property
      platformHeldFunds = Math.max(0, onlineReceived - platformCommission);
    } else if (paymentOption === "pay_at_property") {
      platformHeldFunds = 0;
      pendingCommissionPayableToPlatform = platformCommission;
    }
  }

  // 7. Payment Status Mapping
  let paymentStatus: BookingFinancials["paymentStatus"] = "unpaid";
  if (b.refundStatus === "full" || b.paymentStatus === "refunded") {
    paymentStatus = "refunded";
  } else if (b.refundStatus === "partial") {
    paymentStatus = "partially_refunded";
  } else if (b.paymentStatus === "failed") {
    paymentStatus = "failed";
  } else if (b.paymentStatus === "pending") {
    paymentStatus = "pending";
  } else if (grossTotalReceived > 0) {
    paymentStatus = outstandingBalance === 0 ? "paid" : "partially_paid";
  }

  return {
    bookingId,
    bookingReference,
    grossBookingValue,
    adjustedPayableAmount,
    onlineReceived,
    propertyReceived,
    grossTotalReceived,
    refundedAmount,
    refundAmount: refundedAmount,
    netTotalReceived,
    outstandingBalance,
    overpayment,
    hasDiscrepancy,
    discrepancyReason,
    platformCommission,
    taxAmount,
    netOwnerEarnings,
    platformHeldFunds,
    pendingCommissionPayableToPlatform,
    paymentOption,
    paymentStatus,
    stayStatus,
    bookingStatus,
    isEligibleForEarnings,
  };
}

/**
 * Aggregates high-level financial KPIs from a list of bookings and settlements.
 */
export function aggregateFinancialMetrics(
  bookings: Record<string, any>[],
  settlements: Record<string, any>[] = []
): FinancialKPIMetrics {
  let grossBookingValue = 0;
  let grossPaymentsCollected = 0;
  let refunds = 0;
  let onlinePayments = 0;
  let propertyPayments = 0;
  let platformDeductions = 0;
  let netOwnerEarnings = 0;
  let outstandingGuestBalances = 0;
  let totalOverpayments = 0;
  let reconciliationDiscrepancies = 0;

  for (const b of bookings) {
    const fin = calculateBookingFinancials(b);
    grossBookingValue += fin.grossBookingValue;
    grossPaymentsCollected += fin.grossTotalReceived;
    refunds += fin.refundedAmount;
    onlinePayments += fin.onlineReceived;
    propertyPayments += fin.propertyReceived;
    platformDeductions += fin.platformCommission;
    netOwnerEarnings += fin.netOwnerEarnings;
    outstandingGuestBalances += fin.outstandingBalance;
    totalOverpayments += fin.overpayment;
    if (fin.hasDiscrepancy) reconciliationDiscrepancies++;
  }

  const netPaymentsCollected = grossPaymentsCollected - refunds;

  // Process Settlement Ledger
  let amountSettled = 0;
  let pendingSettlements = 0;

  for (const s of settlements) {
    const net = Number(s.netSettlementAmount || 0);
    const status = (s.settlementStatus || s.status || "PENDING").toUpperCase();
    if (status === "SETTLED") {
      amountSettled += net;
    } else if (status === "PENDING" || status === "PROCESSING" || status === "ON_HOLD") {
      pendingSettlements += net;
    }
  }

  return {
    grossBookingValue,
    grossPaymentsCollected,
    refunds,
    netPaymentsCollected,
    onlinePayments,
    propertyPayments,
    platformDeductions,
    netOwnerEarnings,
    amountSettled,
    pendingSettlements,
    outstandingGuestBalances,
    totalOverpayments,
    reconciliationDiscrepancies,
  };
}

function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function toLocalHourKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  const h = String(d.getHours()).padStart(2, "0");
  return `${y}-${m}-${day}T${h}:00`;
}

/**
 * Generates structured time-series data points for charts.
 */
export function buildRevenueChartBuckets(
  bookings: Record<string, any>[],
  bucketTypeOrOptions: "hour" | "day" | "month" | { startDate: Date; endDate: Date; bucketType: "hour" | "day" | "month" },
  maybeStart?: Date,
  maybeEnd?: Date
): RevenueChartPoint[] {
  let bucketType: "hour" | "day" | "month" = "day";
  let startDate: Date;
  let endDate: Date;

  if (typeof bucketTypeOrOptions === "object") {
    bucketType = bucketTypeOrOptions.bucketType;
    startDate = bucketTypeOrOptions.startDate;
    endDate = bucketTypeOrOptions.endDate;
  } else {
    bucketType = bucketTypeOrOptions;
    startDate = maybeStart || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    endDate = maybeEnd || new Date();
  }

  const bucketsMap = new Map<string, RevenueChartPoint>();

  // Initialize all date buckets within range to prevent gaps
  const current = new Date(startDate);
  while (current <= endDate) {
    let key = "";
    let label = "";

    if (bucketType === "hour") {
      key = toLocalHourKey(current);
      label = `${String(current.getHours()).padStart(2, "0")}:00`;
      current.setHours(current.getHours() + 1);
    } else if (bucketType === "day") {
      key = toLocalDateKey(current);
      label = current.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
      current.setDate(current.getDate() + 1);
    } else {
      key = `${current.getFullYear()}-${(current.getMonth() + 1).toString().padStart(2, "0")}`;
      label = current.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      current.setMonth(current.getMonth() + 1);
    }

    if (!bucketsMap.has(key)) {
      bucketsMap.set(key, {
        key,
        label,
        collectedPayments: 0,
        collected: 0,
        netOwnerEarnings: 0,
        grossBookingValue: 0,
        bookingsCount: 0,
      });
    }
  }

  // Aggregate bookings into the generated buckets
  for (const b of bookings) {
    const bookingDate = new Date(b.createdAt || b.bookingDate || Date.now());
    if (bookingDate.getTime() < startDate.getTime() || bookingDate.getTime() > endDate.getTime()) continue;

    let key = "";
    if (bucketType === "hour") {
      key = toLocalHourKey(bookingDate);
    } else if (bucketType === "day") {
      key = toLocalDateKey(bookingDate);
    } else {
      key = `${bookingDate.getFullYear()}-${(bookingDate.getMonth() + 1).toString().padStart(2, "0")}`;
    }

    let bucket = bucketsMap.get(key);
    if (!bucket) {
      // Fallback: insert bucket if on boundary
      const label =
        bucketType === "hour"
          ? `${String(bookingDate.getHours()).padStart(2, "0")}:00`
          : bucketType === "day"
          ? bookingDate.toLocaleDateString("en-IN", { month: "short", day: "numeric" })
          : bookingDate.toLocaleDateString("en-IN", { month: "short", year: "2-digit" });
      bucket = {
        key,
        label,
        collectedPayments: 0,
        collected: 0,
        netOwnerEarnings: 0,
        grossBookingValue: 0,
        bookingsCount: 0,
      };
      bucketsMap.set(key, bucket);
    }

    const fin = calculateBookingFinancials(b);
    bucket.grossBookingValue += fin.grossBookingValue;
    bucket.collectedPayments += fin.netTotalReceived;
    bucket.collected += fin.netTotalReceived;
    bucket.netOwnerEarnings += fin.netOwnerEarnings;
    bucket.bookingsCount += 1;
  }

  return Array.from(bucketsMap.values());
}

/**
 * Builds property-wise breakdown of revenue, collections, and settlements.
 */
export function buildPropertyWiseRevenue(
  bookings: Record<string, any>[],
  properties: Array<{ _id: string; name: string; type: string }>,
  settlements: Record<string, any>[] = []
): PropertyRevenueBreakdown[] {
  const propertyMap = new Map<string, PropertyRevenueBreakdown>();

  for (const p of properties) {
    propertyMap.set(p._id, {
      propertyId: p._id,
      propertyName: p.name,
      propertyType: p.type,
      totalBookings: 0,
      bookingsCount: 0,
      grossBookingValue: 0,
      grossRevenue: 0,
      paymentsCollected: 0,
      platformCommission: 0,
      netOwnerEarnings: 0,
      directCollected: 0,
      onlineCollected: 0,
      outstandingBalance: 0,
      amountSettled: 0,
      pendingSettlements: 0,
    });
  }

  for (const b of bookings) {
    const propId = String(b.hotelId || b.homestayId || b.propertyId || "");
    const entry = propertyMap.get(propId);
    if (entry) {
      const fin = calculateBookingFinancials(b);
      entry.totalBookings += 1;
      entry.bookingsCount = (entry.bookingsCount || 0) + 1;
      entry.grossBookingValue += fin.grossBookingValue;
      entry.grossRevenue = (entry.grossRevenue || 0) + fin.grossBookingValue;
      entry.paymentsCollected += fin.netTotalReceived;
      entry.platformCommission = (entry.platformCommission || 0) + fin.platformCommission;
      entry.netOwnerEarnings += fin.netOwnerEarnings;
      entry.directCollected = (entry.directCollected || 0) + fin.propertyReceived;
      entry.onlineCollected = (entry.onlineCollected || 0) + fin.onlineReceived;
      entry.outstandingBalance = (entry.outstandingBalance || 0) + fin.outstandingBalance;
    }
  }

  // Map settlements if allocated to properties
  for (const s of settlements) {
    if (Array.isArray(s.bookingAllocations)) {
      for (const alloc of s.bookingAllocations) {
        const propId = String(alloc.propertyId || "");
        const entry = propertyMap.get(propId);
        if (entry) {
          const status = (s.settlementStatus || s.status || "PENDING").toUpperCase();
          const amount = Number(alloc.netSettlementAmount || alloc.netOwnerAllocation || 0);
          if (status === "SETTLED") {
            entry.amountSettled += amount;
          } else if (status === "PENDING" || status === "PROCESSING" || status === "ON_HOLD") {
            entry.pendingSettlements += amount;
          }
        }
      }
    }
  }

  return Array.from(propertyMap.values());
}
