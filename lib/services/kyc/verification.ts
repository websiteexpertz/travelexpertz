/**
 * KYC Verification Orchestration Service
 * Handles identity matching, document verification workflows,
 * status calculation, and authoritative KYC badge synchronization.
 */

import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import {
  KycDocumentType,
  KycStatusResponse,
  KycVerificationRecord,
  KycVerificationStatus,
} from "./types";
import { isDigiLockerConfigured } from "./config";
import { IKycProvider, MockDigiLockerProvider } from "./provider";
import { OfficialDigiLockerProvider } from "./digilocker";

/**
 * Normalizes name strings for comparison: strips honorifics/salutations, punctuation, and extra whitespace
 */
export function normalizeNameForMatch(name: string): string[] {
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|shri|smt|shree|dr|prof)\.?\b/gi, "")
    .replace(/[^a-z0-9\s]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

/**
 * Compares registered owner name against name on government document
 */
export function matchOwnerIdentity(
  registeredName: string,
  docVerifiedName: string
): { match: boolean; score: number; reviewRequired: boolean; reason?: string } {
  const regTokens = normalizeNameForMatch(registeredName);
  const docTokens = normalizeNameForMatch(docVerifiedName);

  if (regTokens.length === 0 || docTokens.length === 0) {
    return {
      match: false,
      score: 0,
      reviewRequired: true,
      reason: "Empty or missing name token",
    };
  }

  // Exact match check
  const regFull = regTokens.join(" ");
  const docFull = docTokens.join(" ");
  if (regFull === docFull) {
    return { match: true, score: 100, reviewRequired: false };
  }

  // Count common tokens
  const regSet = new Set(regTokens);
  const common = docTokens.filter((token) => regSet.has(token));

  // If first and last name match exactly (middle name added/omitted)
  if (
    regTokens.length >= 2 &&
    docTokens.length >= 2 &&
    regTokens[0] === docTokens[0] &&
    regTokens[regTokens.length - 1] === docTokens[docTokens.length - 1]
  ) {
    return { match: true, score: 90, reviewRequired: false };
  }

  const overlapScore = Math.round(
    (common.length / Math.max(regTokens.length, docTokens.length)) * 100
  );

  if (overlapScore >= 70) {
    return {
      match: true,
      score: overlapScore,
      reviewRequired: false,
    };
  }

  if (overlapScore >= 30) {
    return {
      match: false,
      score: overlapScore,
      reviewRequired: true,
      reason: `Name variation requires administrative review: "${registeredName}" vs "${docVerifiedName}"`,
    };
  }

  return {
    match: false,
    score: overlapScore,
    reviewRequired: false,
    reason: `Identity mismatch: Name on card "${docVerifiedName}" does not match host "${registeredName}"`,
  };
}

/**
 * Returns active provider: uses MockDigiLockerProvider if MOCK_KYC=true or in test env
 */
export function getActiveKycProvider(forceMock = false): IKycProvider {
  if (forceMock || process.env.MOCK_KYC === "true" || process.env.NODE_ENV === "test") {
    return new MockDigiLockerProvider();
  }
  return new OfficialDigiLockerProvider();
}

/**
 * Retrieves authoritative document verification statuses for an owner
 */
export async function getOwnerKycStatus(
  canonicalOwnerIds: ObjectId[]
): Promise<KycStatusResponse> {
  const isConfigured = isDigiLockerConfigured();
  const db = await getDb();
  const collection = db.collection<KycVerificationRecord>("owner_kyc_verifications");

  const records = await collection
    .find({ canonicalOwnerId: { $in: canonicalOwnerIds } })
    .toArray();

  const panRecord = records.find((r) => r.documentType === "pan");
  const aadhaarRecord = records.find((r) => r.documentType === "aadhaar");

  let verifiedCount = 0;
  if (panRecord?.status === "VERIFIED") verifiedCount++;
  if (aadhaarRecord?.status === "VERIFIED") verifiedCount++;

  let overallStatus: KycStatusResponse["overallStatus"] = "NOT_STARTED";
  if (!isConfigured) {
    overallStatus = "CONFIG_REQUIRED";
  } else if (verifiedCount === 2) {
    overallStatus = "VERIFIED";
  } else if (verifiedCount === 1) {
    overallStatus = "PARTIALLY_VERIFIED";
  } else if (
    panRecord?.status === "REVIEW_REQUIRED" ||
    aadhaarRecord?.status === "REVIEW_REQUIRED"
  ) {
    overallStatus = "ACTION_REQUIRED";
  } else if (
    panRecord?.status === "PENDING" ||
    aadhaarRecord?.status === "PENDING"
  ) {
    overallStatus = "PENDING";
  }

  // Find latest verification date
  let lastVerifiedDate: string | null = null;
  const verifiedDates = [panRecord?.verifiedAt, aadhaarRecord?.verifiedAt]
    .filter(Boolean)
    .map((d) => new Date(d!).getTime());
  if (verifiedDates.length > 0) {
    lastVerifiedDate = new Date(Math.max(...verifiedDates)).toISOString();
  }

  const formatDocStatus = (
    type: KycDocumentType,
    rec?: KycVerificationRecord
  ) => {
    let status: KycVerificationStatus = "NOT_STARTED";
    if (!isConfigured) {
      status = "CONFIG_REQUIRED";
    } else if (rec) {
      status = rec.status;
    }

    return {
      documentType: type,
      name:
        type === "pan"
          ? "Permanent Account Number (PAN)"
          : "Aadhaar Card (UIDAI)",
      status,
      maskedIdentifier: rec?.status === "VERIFIED" ? rec.maskedIdentifier : null,
      verifiedAt: rec?.verifiedAt ? new Date(rec.verifiedAt).toISOString() : null,
      retryAllowed: status !== "VERIFIED" && isConfigured,
      errorInfo: rec?.reviewReason || null,
    };
  };

  return {
    isConfigured,
    overallStatus,
    verifiedCount,
    totalDocuments: 2,
    lastVerificationDate: lastVerifiedDate,
    documents: {
      pan: formatDocStatus("pan", panRecord),
      aadhaar: formatDocStatus("aadhaar", aadhaarRecord),
    },
    canInitiate: isConfigured,
  };
}

/**
 * Synchronizes overall owner verification status in propertyowners & users collections.
 * Only marks verified: true when BOTH PAN and Aadhaar are authoritatively VERIFIED.
 */
export async function synchronizeOwnerKycBadge(canonicalOwnerIds: ObjectId[]): Promise<boolean> {
  const db = await getDb();
  const kycCol = db.collection<KycVerificationRecord>("owner_kyc_verifications");
  const propertyOwnersCol = db.collection("propertyowners");
  const usersCol = db.collection("users");

  const verifiedDocs = await kycCol
    .find({
      canonicalOwnerId: { $in: canonicalOwnerIds },
      status: "VERIFIED",
    })
    .toArray();

  const hasVerifiedPan = verifiedDocs.some((d) => d.documentType === "pan");
  const hasVerifiedAadhaar = verifiedDocs.some((d) => d.documentType === "aadhaar");
  const isFullyVerified = hasVerifiedPan && hasVerifiedAadhaar;

  const updateFields: Record<string, unknown> = {
    kycVerified: isFullyVerified,
    verified: isFullyVerified,
    isVerified: isFullyVerified,
    kycStatus: isFullyVerified
      ? "verified"
      : verifiedDocs.length > 0
      ? "partially_verified"
      : "not_verified",
    updatedAt: new Date(),
  };

  if (isFullyVerified) {
    updateFields.kycVerifiedAt = new Date();
  }

  await propertyOwnersCol.updateMany(
    { _id: { $in: canonicalOwnerIds } },
    { $set: updateFields }
  );

  await usersCol.updateMany(
    { _id: { $in: canonicalOwnerIds } },
    { $set: updateFields }
  );

  return isFullyVerified;
}
