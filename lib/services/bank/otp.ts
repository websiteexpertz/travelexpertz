import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { BankInputPayload, OwnerOtpChallenge } from "./types";
import { getOtpHmacSecret } from "./config";
import { sendBankAuthorizationOtp } from "./sms-adapter";
import { logBankAuditEvent } from "./audit";

/**
 * Generates a cryptographically secure 6-digit OTP.
 * Strictly uses crypto.randomInt (not Math.random).
 */
export function generateSecureOtp(): string {
  return crypto.randomInt(100000, 1000000).toString();
}

/**
 * Computes a keyed HMAC-SHA256 digest of normalized bank account details bound to the owner and phone.
 * If any bank detail is changed during authorization, this digest will mismatch and reject the OTP.
 */
export function computePayloadDigest(
  ownerId: string,
  payload: BankInputPayload,
  phone: string
): string {
  const secret = getOtpHmacSecret();
  const normalized = [
    ownerId.trim(),
    payload.accountHolderName.trim().toLowerCase(),
    payload.bankName.trim().toLowerCase(),
    payload.accountNumber.trim(), // preserves leading zeros
    payload.ifscCode.trim().toUpperCase(),
    phone.trim(),
  ].join("::");

  return crypto.createHmac("sha256", secret).update(normalized).digest("hex");
}

/**
 * Computes a keyed HMAC-SHA256 of the 6-digit OTP.
 */
export function computeOtpHmac(otp: string): string {
  const secret = getOtpHmacSecret();
  return crypto.createHmac("sha256", secret).update(otp.trim()).digest("hex");
}

/**
 * Constant-time comparison of OTP HMACs to prevent timing side-channel attacks.
 */
export function verifyOtpHmac(submittedOtp: string, storedHmac: string): boolean {
  if (!submittedOtp || submittedOtp.length !== 6 || !storedHmac) {
    return false;
  }
  const submittedHmac = computeOtpHmac(submittedOtp);
  const a = Buffer.from(submittedHmac, "hex");
  const b = Buffer.from(storedHmac, "hex");
  if (a.length !== b.length) {
    return false;
  }
  return crypto.timingSafeEqual(a, b);
}

export interface CreateChallengeResult {
  success: boolean;
  challengeId?: string;
  resendAfterSeconds?: number;
  expiresInSeconds?: number;
  error?: string;
  statusCode?: number;
}

/**
 * Creates and dispatches a secure 6-digit OTP challenge for bank account registration.
 */
export async function createBankOtpChallenge(
  ownerId: ObjectId,
  phone: string,
  maskedPhone: string,
  payload: BankInputPayload,
  purpose: "BANK_ACCOUNT_REGISTRATION" | "BANK_ACCOUNT_CHANGE"
): Promise<CreateChallengeResult> {
  const db = await getDb();
  const challengesCol = db.collection<OwnerOtpChallenge>("owner_otp_challenges");

  const now = new Date();

  // 1. Rate limiting: Enforce 60-second resend cooldown
  const activeRecent = await challengesCol.findOne({
    ownerId,
    purpose,
    status: "PENDING",
    createdAt: { $gte: new Date(now.getTime() - 60 * 1000) },
  });

  if (activeRecent) {
    const elapsedSeconds = Math.floor((now.getTime() - new Date(activeRecent.createdAt).getTime()) / 1000);
    const remaining = Math.max(1, 60 - elapsedSeconds);
    return {
      success: false,
      error: `Please wait ${remaining} seconds before requesting another verification code.`,
      resendAfterSeconds: remaining,
      statusCode: 429,
    };
  }

  // 2. Rate limiting: Enforce max 5 OTP requests per hour per owner
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
  const hourlyCount = await challengesCol.countDocuments({
    ownerId,
    createdAt: { $gte: oneHourAgo },
  });

  if (hourlyCount >= 5) {
    return {
      success: false,
      error: "Hourly verification limit exceeded. Please try again after some time.",
      statusCode: 429,
    };
  }

  // 3. Invalidate/supersede all existing pending challenges for this owner and purpose
  await challengesCol.updateMany(
    { ownerId, purpose, status: "PENDING" },
    { $set: { status: "SUPERSEDED" } }
  );

  // 4. Generate cryptographically secure OTP and HMAC
  const otp = generateSecureOtp();
  const otpHmac = computeOtpHmac(otp);
  const payloadDigest = computePayloadDigest(String(ownerId), payload, phone);
  const challengeId = `chn_${crypto.randomBytes(16).toString("hex")}`;

  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000); // 5 minutes
  const resendAvailableAt = new Date(now.getTime() + 60 * 1000); // 60 seconds

  const challengeRecord: OwnerOtpChallenge = {
    challengeId,
    ownerId,
    purpose,
    phone,
    payloadDigest,
    otpHmac,
    attempts: 0,
    maxAttempts: 3,
    resendAvailableAt,
    expiresAt,
    status: "PENDING",
    createdAt: now,
  };

  await challengesCol.insertOne(challengeRecord);

  // 5. Dispatch SMS
  const smsResult = await sendBankAuthorizationOtp(phone, maskedPhone, otp);
  if (!smsResult.success) {
    await challengesCol.updateOne(
      { challengeId },
      { $set: { status: "FAILED" } }
    );
    await logBankAuditEvent(ownerId, String(ownerId), "OTP_DELIVERY_FAILED", {
      challengeId,
      error: smsResult.error,
    });
    return {
      success: false,
      error: smsResult.error || "Failed to deliver SMS code.",
      statusCode: 503,
    };
  }

  await logBankAuditEvent(ownerId, String(ownerId), "OTP_REQUESTED", {
    challengeId,
    purpose,
  });

  return {
    success: true,
    challengeId,
    resendAfterSeconds: 60,
    expiresInSeconds: 300,
  };
}

export interface VerifyChallengeResult {
  success: boolean;
  challenge?: OwnerOtpChallenge;
  error?: string;
  statusCode?: number;
  remainingAttempts?: number;
}

/**
 * Validates and atomically consumes a bank authorization OTP challenge.
 */
export async function verifyAndConsumeBankOtpChallenge(
  ownerId: ObjectId,
  challengeId: string,
  submittedOtp: string,
  payload: BankInputPayload,
  phone: string
): Promise<VerifyChallengeResult> {
  const db = await getDb();
  const challengesCol = db.collection<OwnerOtpChallenge>("owner_otp_challenges");

  const challenge = await challengesCol.findOne({
    challengeId,
    ownerId,
  });

  if (!challenge) {
    return {
      success: false,
      error: "Verification session not found. Please request a new code.",
      statusCode: 404,
    };
  }

  if (challenge.status !== "PENDING") {
    if (challenge.status === "CONSUMED") {
      return {
        success: false,
        error: "Verification code has already been used. Please request a new code.",
        statusCode: 400,
      };
    }
    if (challenge.status === "EXPIRED") {
      return {
        success: false,
        error: "Verification code has expired. Please request a new code.",
        statusCode: 400,
      };
    }
    return {
      success: false,
      error: "Verification session is no longer valid. Please request a new code.",
      statusCode: 400,
    };
  }

  const now = new Date();
  if (now > new Date(challenge.expiresAt)) {
    await challengesCol.updateOne(
      { _id: challenge._id },
      { $set: { status: "EXPIRED" } }
    );
    await logBankAuditEvent(ownerId, String(ownerId), "OTP_CHALLENGE_EXPIRED", {
      challengeId,
    });
    return {
      success: false,
      error: "Verification code has expired. Please request a new code.",
      statusCode: 400,
    };
  }

  if (challenge.attempts >= challenge.maxAttempts) {
    await challengesCol.updateOne(
      { _id: challenge._id },
      { $set: { status: "FAILED" } }
    );
    return {
      success: false,
      error: "Maximum verification attempts exceeded. Please request a new code.",
      statusCode: 400,
    };
  }

  // Validate payload binding: ensure exact bank details match the challenge digest
  const expectedDigest = computePayloadDigest(String(ownerId), payload, phone);
  if (expectedDigest !== challenge.payloadDigest) {
    await challengesCol.updateOne(
      { _id: challenge._id },
      { $inc: { attempts: 1 } }
    );
    return {
      success: false,
      error: "Bank details have changed since verification code was issued. Please request a new code.",
      statusCode: 400,
    };
  }

  // Constant-time OTP HMAC verification
  const isValid = verifyOtpHmac(submittedOtp, challenge.otpHmac);
  if (!isValid) {
    const updatedAttempts = challenge.attempts + 1;
    const remaining = Math.max(0, challenge.maxAttempts - updatedAttempts);

    if (updatedAttempts >= challenge.maxAttempts) {
      await challengesCol.updateOne(
        { _id: challenge._id },
        { $set: { attempts: updatedAttempts, status: "FAILED" } }
      );
      await logBankAuditEvent(ownerId, String(ownerId), "OTP_VERIFICATION_FAILED", {
        challengeId,
        reason: "MAX_ATTEMPTS_EXCEEDED",
      });
      return {
        success: false,
        error: "Maximum verification attempts exceeded. Please request a new code.",
        remainingAttempts: 0,
        statusCode: 400,
      };
    }

    await challengesCol.updateOne(
      { _id: challenge._id },
      { $set: { attempts: updatedAttempts } }
    );
    await logBankAuditEvent(ownerId, String(ownerId), "OTP_VERIFICATION_FAILED", {
      challengeId,
      remainingAttempts: remaining,
    });
    return {
      success: false,
      error: `Invalid verification code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
      remainingAttempts: remaining,
      statusCode: 400,
    };
  }

  // Atomically consume challenge
  const consumeRes = await challengesCol.findOneAndUpdate(
    { _id: challenge._id, status: "PENDING" },
    { $set: { status: "CONSUMED", consumedAt: now } },
    { returnDocument: "after" }
  );

  if (!consumeRes) {
    return {
      success: false,
      error: "Failed to atomically consume verification session. Please retry.",
      statusCode: 409,
    };
  }

  await logBankAuditEvent(ownerId, String(ownerId), "MOBILE_AUTHORIZATION_SUCCEEDED", {
    challengeId,
  });

  return {
    success: true,
    challenge: consumeRes,
  };
}
