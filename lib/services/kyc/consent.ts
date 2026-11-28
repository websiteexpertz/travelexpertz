/**
 * KYC Owner Consent Management Service
 * Manages explicit consent records, versions, and withdrawal workflows.
 */

import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { KycConsentRecord, KycDocumentType } from "./types";
import { logKycAuditEvent } from "./audit";

export const CURRENT_CONSENT_VERSION = "1.0";
export const KYC_CONSENT_PURPOSE =
  "Government-authorized identity verification for Yatra Expertz property host onboarding and payout compliance.";

export async function recordKycConsent(params: {
  canonicalOwnerId: ObjectId;
  documentType: KycDocumentType;
  consentGiven: boolean;
  ipAddress?: string;
  userAgent?: string;
}): Promise<KycConsentRecord> {
  const db = await getDb();
  const collection = db.collection<KycConsentRecord>("owner_kyc_consents");

  const record: KycConsentRecord = {
    canonicalOwnerId: params.canonicalOwnerId,
    documentType: params.documentType,
    purpose: KYC_CONSENT_PURPOSE,
    consentGiven: params.consentGiven,
    consentVersion: CURRENT_CONSENT_VERSION,
    consentedAt: new Date(),
    ipAddress: params.ipAddress,
    userAgent: params.userAgent,
    createdAt: new Date(),
  };

  await collection.insertOne(record);

  await logKycAuditEvent({
    canonicalOwnerId: params.canonicalOwnerId,
    event: params.consentGiven ? "KYC_CONSENT_GRANTED" : "KYC_CONSENT_DENIED",
    provider: "digilocker",
    status: params.consentGiven ? "PENDING" : "CONSENT_DENIED",
    documentType: params.documentType,
    metadata: { consentVersion: CURRENT_CONSENT_VERSION },
  });

  return record;
}

export async function revokeKycConsent(
  canonicalOwnerId: ObjectId,
  documentType: KycDocumentType
): Promise<boolean> {
  const db = await getDb();
  const consentsCollection = db.collection<KycConsentRecord>("owner_kyc_consents");
  const verificationsCollection = db.collection("owner_kyc_verifications");

  await consentsCollection.updateMany(
    { canonicalOwnerId, documentType, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date(), consentGiven: false } }
  );

  // Update verification record to REVOKED status
  await verificationsCollection.updateMany(
    { canonicalOwnerId, documentType },
    { $set: { status: "REVOKED", revokedAt: new Date(), updatedAt: new Date() } }
  );

  await logKycAuditEvent({
    canonicalOwnerId,
    event: "KYC_REVOKED",
    provider: "digilocker",
    status: "REVOKED",
    documentType,
  });

  return true;
}
