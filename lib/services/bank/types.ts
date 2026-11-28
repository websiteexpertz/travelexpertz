import { ObjectId } from "mongodb";

export type BankVerificationStatus =
  | "NOT_STARTED"
  | "CONFIG_REQUIRED"
  | "PENDING"
  | "ACCOUNT_VALIDATED"
  | "VERIFIED"
  | "REVIEW_REQUIRED"
  | "FAILED"
  | "REVOKED";

export type BankAccountStatus = "ACTIVE" | "REPLACED" | "SUSPENDED";

export interface EncryptedAccountNumber {
  ciphertext: string;
  iv: string;
  authTag: string;
  keyVersion: string;
  algorithm: "aes-256-gcm";
}

export interface MobileAuthorizationRecord {
  verified: boolean;
  challengeId: string;
  authorizedPhone: string;
  authorizedAt: Date;
  payloadDigest: string;
}

export interface BankVerificationRecord {
  status: BankVerificationStatus;
  provider: "cashfree" | "mock" | "manual";
  referenceId?: string;
  utr?: string;
  nameAtBank?: string;
  nameMatchScore?: number;
  nameMatchResult?: "DIRECT_MATCH" | "PARTIAL_MATCH" | "NO_MATCH";
  verifiedAt?: Date;
  failureReason?: string;
  remarks?: string;
}

export interface OwnerBankAccount {
  _id?: ObjectId;
  ownerId: ObjectId;
  accountVersion: number;
  accountHolderName: string;
  bankName: string;
  encryptedAccountNumber: EncryptedAccountNumber;
  accountNumberLast4: string;
  maskedAccountNumber: string;
  ifscCode: string;
  mobileAuthorization: MobileAuthorizationRecord;
  bankVerification: BankVerificationRecord;
  accountStatus: BankAccountStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type OtpChallengeStatus =
  | "PENDING"
  | "CONSUMED"
  | "EXPIRED"
  | "FAILED"
  | "SUPERSEDED";

export interface OwnerOtpChallenge {
  _id?: ObjectId;
  challengeId: string;
  ownerId: ObjectId;
  purpose: "BANK_ACCOUNT_REGISTRATION" | "BANK_ACCOUNT_CHANGE";
  phone: string;
  payloadDigest: string;
  otpHmac: string;
  attempts: number;
  maxAttempts: number;
  resendAvailableAt: Date;
  expiresAt: Date;
  consumedAt?: Date;
  status: OtpChallengeStatus;
  createdAt: Date;
}

export interface BankAuditLog {
  _id?: ObjectId;
  ownerId: ObjectId;
  actorId: string;
  action:
    | "BANK_REGISTRATION_INITIATED"
    | "OTP_REQUESTED"
    | "OTP_DELIVERY_FAILED"
    | "OTP_VERIFICATION_FAILED"
    | "OTP_CHALLENGE_EXPIRED"
    | "MOBILE_AUTHORIZATION_SUCCEEDED"
    | "BANK_ACCOUNT_CREATED"
    | "BANK_ACCOUNT_REPLACED"
    | "OWNERSHIP_VERIFICATION_INITIATED"
    | "BANK_ACCOUNT_VALIDATED"
    | "OWNERSHIP_VERIFICATION_COMPLETED"
    | "REVIEW_REQUIRED"
    | "VERIFICATION_FAILED";
  bankAccountId?: ObjectId;
  accountVersion?: number;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

export interface MaskedBankAccountResponse {
  id: string;
  accountHolderName: string;
  bankName: string;
  maskedAccountNumber: string;
  accountNumberLast4: string;
  ifscCode: string;
  accountVersion: number;
  accountStatus: BankAccountStatus;
  mobileAuthorization: {
    verified: boolean;
    authorizedAt: string;
    maskedPhone: string;
  };
  bankVerification: {
    status: BankVerificationStatus;
    provider: string;
    nameAtBank?: string;
    verifiedAt?: string;
    remarks?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface BankInputPayload {
  accountHolderName: string;
  bankName: string;
  accountNumber: string;
  confirmAccountNumber: string;
  ifscCode: string;
}
