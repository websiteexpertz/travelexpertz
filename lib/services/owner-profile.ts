/**
 * Authoritative Owner Profile helper services:
 * - Dynamic profile completion calculation
 * - Phone number masking
 * - Language sanitization and deduplication
 */

export interface PropertyStats {
  hasProperties: boolean;
  count: number;
  hasAddressConfigured: boolean;
  hasContactConfigured: boolean;
}

export interface ProfileCompletionResult {
  percentage: number;
  breakdown: {
    fullName: boolean;
    email: boolean;
    phone: boolean;
    photo: boolean;
    languages: boolean;
    propertyAddress: boolean | "not_applicable";
    propertyContact: boolean | "not_applicable";
    kycReady: boolean;
    bankReady: boolean;
  };
}

/**
 * Calculates dynamic profile completion percentage distinguishing personal profile
 * readiness from KYC and Bank verification readiness.
 * If owner has 0 properties, property components are marked "not_applicable" and
 * weights are normalized over personal items so the owner is not penalized.
 */
export function calculateProfileCompletion(
  owner: Record<string, unknown>,
  stats: PropertyStats,
  bankReadyOverride?: boolean
): ProfileCompletionResult {
  const ownerNameStr = String(owner.ownerName || owner.fullName || owner.name || "");
  const hasName = Boolean(ownerNameStr.trim().length >= 2);
  const hasEmail = Boolean(String(owner.email || "").trim().includes("@"));
  const hasPhone = Boolean(String(owner.phone || owner.mobile || "").trim().length >= 10);
  const hasPhoto = Boolean(String(owner.profileImage || owner.avatar || "").trim().length > 0);

  let languages: string[] = [];
  if (Array.isArray(owner.languages)) {
    languages = owner.languages.map(String);
  } else if (typeof owner.languages === "string" && owner.languages.trim()) {
    languages = owner.languages.split(",").map((s: string) => s.trim()).filter(Boolean);
  }
  const hasLanguages = languages.length > 0;

  let score = 0;
  if (stats.hasProperties) {
    if (hasName) score += 15;
    if (hasEmail) score += 15;
    if (hasPhone) score += 15;
    if (hasPhoto) score += 15;
    if (hasLanguages) score += 15;
    if (stats.hasAddressConfigured) score += 12.5;
    if (stats.hasContactConfigured) score += 12.5;
  } else {
    if (hasName) score += 20;
    if (hasEmail) score += 20;
    if (hasPhone) score += 20;
    if (hasPhoto) score += 20;
    if (hasLanguages) score += 20;
  }

  const percentage = Math.min(100, Math.round(score));

  const kycVerified = Boolean(
    owner.verified === true && owner.kycVerified === true
  );

  return {
    percentage,
    breakdown: {
      fullName: hasName,
      email: hasEmail,
      phone: hasPhone,
      photo: hasPhoto,
      languages: hasLanguages,
      propertyAddress: stats.hasProperties ? stats.hasAddressConfigured : "not_applicable",
      propertyContact: stats.hasProperties ? stats.hasContactConfigured : "not_applicable",
      kycReady: kycVerified,
      bankReady: typeof bankReadyOverride === "boolean" ? bankReadyOverride : Boolean(owner.bankReady === true),
    },
  };
}

/**
 * Mask primary phone for privacy (e.g. +91 9876543210 -> +91 ******3210)
 */
export function maskPhoneNumber(phone: string): string {
  const cleaned = phone.replace(/[\s-]/g, "");
  if (!cleaned || cleaned.length < 4) return phone || "";
  const last4 = cleaned.slice(-4);
  const prefix = cleaned.length > 10 ? cleaned.slice(0, cleaned.length - 10) : "";
  return `${prefix ? prefix + " " : ""}******${last4}`;
}
