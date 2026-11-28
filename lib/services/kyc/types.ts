/**
 * Official DigiLocker KYC Types & Domain Model for Yatra Expertz
 */

import { ObjectId } from "mongodb";

export type KycDocumentType = "pan" | "aadhaar";

export type KycVerificationStatus =
  | "NOT_STARTED"
  | "CONFIG_REQUIRED"
  | "PENDING"
  | "VERIFIED"
  | "FAILED"
  | "CONSENT_DENIED"
  | "EXPIRED"
  | "REVOKED"
  | "REVIEW_REQUIRED";

export type KycOverallStatus =
  | "NOT_STARTED"
  | "CONFIG_REQUIRED"
  | "PENDING"
  | "PARTIALLY_VERIFIED"
  | "VERIFIED"
  | "ACTION_REQUIRED";

export interface DigiLockerConfig {
  enabled: boolean;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  environment: "sandbox" | "production";
  authorizeUrl: string;
  tokenUrl: string;
  userUrl: string;
  documentUrl: string;
}

export interface KycSession {
  _id?: ObjectId;
  sessionId: string;
  canonicalOwnerId: ObjectId;
  documentType: KycDocumentType;
  stateHash: string;
  codeVerifier?: string;
  redirectUri: string;
  status: "ACTIVE" | "CONSUMED" | "EXPIRED" | "CANCELLED";
  expiresAt: Date;
  consumedAt?: Date;
  createdAt: Date;
  metadata?: Record<string, unknown>;
}

export interface KycVerificationRecord {
  _id?: ObjectId;
  canonicalOwnerId: ObjectId;
  documentType: KycDocumentType;
  provider: "digilocker" | "mock_provider";
  status: KycVerificationStatus;
  maskedIdentifier: string; // e.g. "ABCDE****F" or "XXXX XXXX 1234"
  verifiedName?: string;
  dob?: string;
  verifiedAt?: Date;
  expiresAt?: Date;
  matchScore?: number; // 0 to 100
  reviewReason?: string;
  revokedAt?: Date;
  consentReference?: string;
  auditRef: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface KycConsentRecord {
  _id?: ObjectId;
  canonicalOwnerId: ObjectId;
  documentType: KycDocumentType;
  purpose: string;
  consentGiven: boolean;
  consentVersion: string;
  consentedAt: Date;
  revokedAt?: Date;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

export interface KycAuditLog {
  _id?: ObjectId;
  canonicalOwnerId: ObjectId;
  event:
    | "KYC_INITIATED"
    | "KYC_CONSENT_GRANTED"
    | "KYC_CONSENT_DENIED"
    | "KYC_TOKEN_EXCHANGED"
    | "KYC_DOCUMENT_FETCHED"
    | "KYC_VERIFIED"
    | "KYC_FAILED"
    | "KYC_REVIEW_REQUIRED"
    | "KYC_REVOKED"
    | "KYC_SESSION_EXPIRED";
  documentType?: KycDocumentType;
  provider: string;
  status: KycVerificationStatus;
  metadata?: Record<string, unknown>; // Never contains PII, secrets, or tokens
  timestamp: Date;
}

export interface KycDocumentStatusInfo {
  documentType: KycDocumentType;
  name: string;
  status: KycVerificationStatus;
  maskedIdentifier: string | null;
  verifiedAt: string | null;
  retryAllowed: boolean;
  errorInfo?: string | null;
}

export interface KycStatusResponse {
  isConfigured: boolean;
  overallStatus: KycOverallStatus;
  verifiedCount: number;
  totalDocuments: number;
  lastVerificationDate: string | null;
  documents: Record<KycDocumentType, KycDocumentStatusInfo>;
  canInitiate: boolean;
}
