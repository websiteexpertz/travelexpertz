import { ObjectId, type Db } from "mongodb";
import { getDb } from "@/lib/db";

export const POLICY_COLLECTION = "system_policies";
export const CANCELLATION_POLICY_TYPE = "cancellation";

// ⚠️ BUSINESS POLICY FLAG
// The supplied percentages represent cancellation CHARGES (not refunds).
// The ordering is unusual: cancellations made MORE than 24h before check-in
// incur a 100% charge, while cancellations made WITHIN 24h incur 50%.
// This is the opposite of typical "free cancellation" policies and must be
// explicitly approved before any automated refund enforcement is enabled.
export const DEFAULT_CANCELLATION_POLICY = {
  title: "Yatra Expertz Cancellation Policy",
  cancellationThresholdHours: 24,
  cancellationRules: [
    {
      thresholdHours: 24,
      chargePercentage: 100,
      label: "Before 24 hours of Check-In",
    },
    {
      thresholdHours: 24,
      chargePercentage: 50,
      label: "Within 24 hours of Check-In",
    },
  ],
  conditions: [
    "Cancellations are permitted only before the scheduled Check-In Time.",
    "No cancellation requests will be accepted after the Check-In Time.",
    "Cancellation requests must be submitted through the official Yatra Expertz website or customer support channels.",
    "The cancellation time will be calculated based on the scheduled Check-In Time mentioned in the booking confirmation.",
    "Once a cancellation is confirmed, applicable refunds will be processed according to the refund policy.",
  ],
};

export type CancellationRule = {
  thresholdHours: number;
  chargePercentage: number;
  label: string;
};

export type CancellationPolicyDocument = {
  _id?: ObjectId;
  policyType: "cancellation";
  title: string;
  version: string;
  status: "published" | "archived";
  cancellationThresholdHours: number;
  cancellationRules: CancellationRule[];
  conditions: string[];
  effectiveFrom: Date;
  createdAt: Date;
  updatedAt: Date;
  updatedBy: string;
};

export type CancellationPolicyInput = {
  title: string;
  cancellationThresholdHours: number;
  cancellationRules: CancellationRule[];
  conditions: string[];
};

function validatePolicyInput(input: CancellationPolicyInput): string | null {
  if (!input.title || !input.title.trim()) return "Policy title is required.";
  const hours = Number(input.cancellationThresholdHours);
  if (!Number.isFinite(hours) || hours <= 0) {
    return "Cancellation threshold must be a positive number of hours.";
  }
  if (!Array.isArray(input.cancellationRules) || input.cancellationRules.length === 0) {
    return "At least one cancellation rule is required.";
  }
  for (const rule of input.cancellationRules) {
    const pct = Number(rule.chargePercentage);
    const thr = Number(rule.thresholdHours);
    if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
      return "Cancellation charge percentages must be between 0 and 100.";
    }
    if (!Number.isFinite(thr) || thr < 0) {
      return "Cancellation threshold hours must be non-negative.";
    }
    if (!rule.label || !rule.label.trim()) {
      return "Each cancellation rule requires a label.";
    }
  }
  if (!Array.isArray(input.conditions) || input.conditions.some((c) => !c || !c.trim())) {
    return "Cancellation conditions cannot be empty.";
  }
  return null;
}

export async function getPublishedCancellationPolicy(
  db?: Db,
): Promise<CancellationPolicyDocument | null> {
  const database = db || (await getDb());
  const collection = database.collection<CancellationPolicyDocument>(POLICY_COLLECTION);
  const published = await collection.findOne({
    policyType: CANCELLATION_POLICY_TYPE,
    status: "published",
  });
  if (published) return published;

  // Seed the official default policy on first access so all properties inherit it.
  const seeded = await seedDefaultCancellationPolicy(database);
  return seeded;
}

export async function getCancellationPolicyHistory(
  db?: Db,
): Promise<CancellationPolicyDocument[]> {
  const database = db || (await getDb());
  const collection = database.collection<CancellationPolicyDocument>(POLICY_COLLECTION);
  return collection
    .find({ policyType: CANCELLATION_POLICY_TYPE })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function seedDefaultCancellationPolicy(
  db?: Db,
): Promise<CancellationPolicyDocument | null> {
  const database = db || (await getDb());
  const collection = database.collection<CancellationPolicyDocument>(POLICY_COLLECTION);
  const existing = await collection.findOne({
    policyType: CANCELLATION_POLICY_TYPE,
    status: "published",
  });
  if (existing) return existing;

  const now = new Date();
  const doc: CancellationPolicyDocument = {
    policyType: CANCELLATION_POLICY_TYPE,
    title: DEFAULT_CANCELLATION_POLICY.title,
    version: "1",
    status: "published",
    cancellationThresholdHours: DEFAULT_CANCELLATION_POLICY.cancellationThresholdHours,
    cancellationRules: DEFAULT_CANCELLATION_POLICY.cancellationRules,
    conditions: DEFAULT_CANCELLATION_POLICY.conditions,
    effectiveFrom: now,
    createdAt: now,
    updatedAt: now,
    updatedBy: "system",
  };
  await collection.insertOne(doc);
  return doc;
}

export async function publishCancellationPolicy(
  input: CancellationPolicyInput,
  updatedBy: string,
  db?: Db,
): Promise<CancellationPolicyDocument> {
  const validationError = validatePolicyInput(input);
  if (validationError) {
    throw new Error(validationError);
  }

  const database = db || (await getDb());
  const collection = database.collection<CancellationPolicyDocument>(POLICY_COLLECTION);

  const now = new Date();
  const previousPublished = await collection.findOne({
    policyType: CANCELLATION_POLICY_TYPE,
    status: "published",
  });

  const previousVersion = previousPublished
    ? parseInt(previousPublished.version, 10) || 0
    : 0;
  const nextVersion = String(previousVersion + 1);

  if (previousPublished) {
    await collection.updateOne(
      { _id: previousPublished._id },
      { $set: { status: "archived", updatedAt: now, updatedBy } },
    );
  }

  const newDoc: CancellationPolicyDocument = {
    policyType: CANCELLATION_POLICY_TYPE,
    title: input.title.trim(),
    version: nextVersion,
    status: "published",
    cancellationThresholdHours: Number(input.cancellationThresholdHours),
    cancellationRules: input.cancellationRules.map((r) => ({
      thresholdHours: Number(r.thresholdHours),
      chargePercentage: Number(r.chargePercentage),
      label: r.label.trim(),
    })),
    conditions: input.conditions.map((c) => c.trim()),
    effectiveFrom: now,
    createdAt: now,
    updatedAt: now,
    updatedBy,
  };

  const result = await collection.insertOne(newDoc);
  newDoc._id = result.insertedId;
  return newDoc;
}

// Human-readable summary of the cancellation policy for display on property pages.
export function cancellationPolicySummary(policy: CancellationPolicyDocument): string {
  const rules = policy.cancellationRules
    .map((r) => `${r.label}: ${r.chargePercentage}% of booking charges`)
    .join(". ");
  return rules;
}

// ───────────────────────────────────────────────────────────────────────────
// Cancellation timing & charge evaluation (Section 10)
//
// Timezone: Asia/Kolkata (IST = UTC + 5:30, no daylight saving).
//
// ⚠️ These helpers compute the applicable cancellation CHARGE only. They do NOT
// apply refunds. Refund amounts are returned as an ADVISORY value based on the
// actually collected amount and must be released only after explicit business
// approval of the charge basis, timing boundaries and refund policy.
// ───────────────────────────────────────────────────────────────────────────

export const SCHEDULED_CHECKIN_TIMEZONE = "Asia/Kolkata";
export const DEFAULT_CHECKIN_TIME_IST = "12:00";
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export type CancellationPolicySnapshot = {
  policyId?: string;
  version?: string;
  title?: string;
  thresholdHours?: number;
  rules: CancellationRule[];
  conditions: string[];
};

// Minimal structural shape of a booking document used for evaluation.
export type BookingLike = {
  [key: string]: unknown;
  cancellationPolicy?: {
    policyId?: string;
    version?: string;
    title?: string;
    thresholdHours?: number;
    rules?: CancellationRule[];
    conditions?: string[];
  };
  amountPaid?: number;
  paidAmount?: number;
  totalPrice?: number;
  pricing?: { totalPrice?: number };
  paymentStatus?: string;
};

export type CancellationChargeEvaluation = {
  canCancel: boolean;
  reason?: string;
  scheduledCheckIn: Date | null;
  hoursBeforeCheckIn: number;
  matchedRule?: CancellationRule;
  chargePercentage: number;
  chargeAmount: number;
  collectedAmount: number;
  // Advisory only — must not be released without approved refund rules.
  refundableCollectedAmount: number;
  requiresManualRefundApproval: boolean;
};

/**
 * Combines a check-in date (YYYY-MM-DD / DD/MM/YYYY / ISO) with a check-in time
 * (HH:MM, interpreted as IST) into an absolute UTC Date.
 */
export function resolveScheduledCheckInTimestamp(
  checkinDate: unknown,
  checkinTime?: unknown,
): Date | null {
  let dateStr = "";
  if (typeof checkinDate === "string") dateStr = checkinDate;
  else if (checkinDate instanceof Date && !Number.isNaN(checkinDate.getTime())) {
    dateStr = checkinDate.toISOString();
  }
  if (!dateStr) return null;

  let year: number;
  let month: number; // 0-based
  let day: number;

  if (dateStr.includes("T")) {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    year = d.getUTCFullYear();
    month = d.getUTCMonth();
    day = d.getUTCDate();
  } else if (dateStr.includes("-")) {
    const parts = dateStr.split("-").map(Number);
    year = parts[0];
    month = parts[1] - 1;
    day = parts[2];
  } else if (dateStr.includes("/")) {
    const parts = dateStr.split("/").map(Number);
    // DD/MM/YYYY
    day = parts[0];
    month = parts[1] - 1;
    year = parts[2];
  } else {
    const d = new Date(dateStr);
    if (Number.isNaN(d.getTime())) return null;
    year = d.getFullYear();
    month = d.getMonth();
    day = d.getDate();
  }

  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }

  const timeStr =
    typeof checkinTime === "string" && checkinTime.trim()
      ? checkinTime.trim()
      : DEFAULT_CHECKIN_TIME_IST;
  const timeParts = timeStr.split(":").map((n) => Number(n));
  const hours = Number.isFinite(timeParts[0]) ? timeParts[0] : 12;
  const minutes = Number.isFinite(timeParts[1]) ? timeParts[1] : 0;

  const utcMs = Date.UTC(year, month, day, hours, minutes) - IST_OFFSET_MS;
  return new Date(utcMs);
}

/**
 * Returns the immutable cancellation-policy snapshot stored on a booking, or
 * null for legacy bookings created before the centralized policy existed.
 */
export function normalizeBookingPolicySnapshot(
  booking: BookingLike | null | undefined,
): CancellationPolicySnapshot | null {
  const snapshot = booking?.cancellationPolicy;
  if (!snapshot || !Array.isArray(snapshot.rules) || snapshot.rules.length === 0) {
    return null;
  }
  return {
    policyId: snapshot.policyId,
    version: snapshot.version,
    title: snapshot.title,
    thresholdHours: snapshot.thresholdHours,
    rules: snapshot.rules as CancellationRule[],
    conditions: Array.isArray(snapshot.conditions) ? snapshot.conditions : [],
  };
}

/**
 * Resolves the amount actually collected for a booking. Uses explicit collected
 * fields first, then falls back to the total only when the payment is confirmed.
 */
export function resolveCollectedAmount(booking: BookingLike | null | undefined): number {
  if (!booking) return 0;
  const explicit = booking.amountPaid ?? booking.paidAmount;
  if (explicit !== undefined && explicit !== null && Number.isFinite(Number(explicit))) {
    return Number(explicit);
  }
  const total = Number(booking.totalPrice ?? booking.pricing?.totalPrice ?? 0);
  if (booking.paymentStatus === "paid") {
    return Number.isFinite(total) ? total : 0;
  }
  return 0;
}

/**
 * Selects the cancellation rule that applies for the given hours-to-check-in.
 * Rules labelled "Within …" apply inside the threshold window; all other rules
 * apply before the window. Boundary (exactly at the threshold) maps to the
 * "Within" rule — pending business confirmation.
 */
export function matchCancellationRule(
  rules: CancellationRule[],
  hoursBeforeCheckIn: number,
): CancellationRule | undefined {
  if (!Array.isArray(rules) || rules.length === 0) return undefined;
  if (!Number.isFinite(hoursBeforeCheckIn)) return rules[0];

  const withinRules = rules.filter((r) => /within/i.test(r.label));
  const beforeRules = rules.filter((r) => !/within/i.test(r.label));

  const applicableWithin = withinRules
    .filter((r) => hoursBeforeCheckIn <= Number(r.thresholdHours))
    .sort((a, b) => Number(a.thresholdHours) - Number(b.thresholdHours));
  if (applicableWithin.length > 0) return applicableWithin[0];

  const applicableBefore = beforeRules
    .filter((r) => hoursBeforeCheckIn > Number(r.thresholdHours))
    .sort((a, b) => Number(b.thresholdHours) - Number(a.thresholdHours));
  if (applicableBefore.length > 0) return applicableBefore[0];

  return rules[0];
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Evaluates whether a booking may be cancelled right now and, if so, the
 * applicable cancellation charge. Never applies refunds.
 */
export function evaluateCancellationCharges(args: {
  rules: CancellationRule[];
  scheduledCheckIn: Date | null;
  bookingAmount: number;
  collectedAmount?: number;
  now?: Date;
}): CancellationChargeEvaluation {
  const now = args.now ?? new Date();
  const bookingAmount = Number(args.bookingAmount) || 0;
  const collectedAmount = Number(args.collectedAmount) || 0;

  const base: CancellationChargeEvaluation = {
    canCancel: false,
    scheduledCheckIn: args.scheduledCheckIn,
    hoursBeforeCheckIn: NaN,
    chargePercentage: 0,
    chargeAmount: 0,
    collectedAmount,
    refundableCollectedAmount: 0,
    requiresManualRefundApproval: true,
  };

  if (!args.scheduledCheckIn || Number.isNaN(args.scheduledCheckIn.getTime())) {
    return {
      ...base,
      reason:
        "Scheduled check-in time is unavailable; the cancellation request must be reviewed manually.",
    };
  }

  const hoursBeforeCheckIn =
    (args.scheduledCheckIn.getTime() - now.getTime()) / (60 * 60 * 1000);

  if (hoursBeforeCheckIn <= 0) {
    return {
      ...base,
      hoursBeforeCheckIn,
      reason:
        "Cancellation is not permitted at or after the scheduled check-in time.",
    };
  }

  const matchedRule = matchCancellationRule(args.rules, hoursBeforeCheckIn);
  const chargePercentage = matchedRule ? Number(matchedRule.chargePercentage) || 0 : 0;
  const chargeAmount = roundMoney((bookingAmount * chargePercentage) / 100);
  const refundableCollectedAmount = Math.max(
    0,
    roundMoney(collectedAmount - chargeAmount),
  );

  return {
    canCancel: true,
    scheduledCheckIn: args.scheduledCheckIn,
    hoursBeforeCheckIn,
    matchedRule,
    chargePercentage,
    chargeAmount,
    collectedAmount,
    refundableCollectedAmount,
    requiresManualRefundApproval: true,
  };
}
