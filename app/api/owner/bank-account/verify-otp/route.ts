import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { BankInputPayload, OwnerBankAccount, MaskedBankAccountResponse } from "@/lib/services/bank/types";
import { verifyAndConsumeBankOtpChallenge } from "@/lib/services/bank/otp";
import { encryptAccountNumber } from "@/lib/services/bank/encryption";
import { logBankAuditEvent } from "@/lib/services/bank/audit";
import { emitOwnerBankDetailsChanged } from "@/lib/owner-notifications/integrations";
import { maskPhoneNumber } from "@/lib/services/owner-profile";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;

    // Managers cannot authorize or save bank settlement accounts
    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot authorize or modify bank settlement accounts." },
        { status: 403 }
      );
    }

    const body = await req.json();

    const challengeId = String(body.challengeId || "").trim();
    const otp = String(body.otp || "").trim();
    const accountHolderName = String(body.accountHolderName || "").trim();
    const bankName = String(body.bankName || "").trim();
    const accountNumber = String(body.accountNumber || "").trim();
    const confirmAccountNumber = String(body.confirmAccountNumber || "").trim();
    const ifscCode = String(body.ifscCode || "").trim().toUpperCase();

    if (!challengeId) {
      return NextResponse.json(
        { error: "Verification challenge ID is required." },
        { status: 400 }
      );
    }

    if (!otp || !/^\d{6}$/.test(otp)) {
      return NextResponse.json(
        { error: "A valid 6-digit verification code is required." },
        { status: 400 }
      );
    }

    if (!accountNumber || accountNumber !== confirmAccountNumber) {
      return NextResponse.json(
        { error: "Account numbers do not match." },
        { status: 400 }
      );
    }

    const payload: BankInputPayload = {
      accountHolderName,
      bankName,
      accountNumber,
      confirmAccountNumber,
      ifscCode,
    };

    const db = await getDb();
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const primaryOwnerId = canonicalOwnerIds[0];

    const fullOwnerDoc = (await db.collection("propertyowners").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null || (await db.collection("users").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null;

    const registeredPhone = String(fullOwnerDoc?.phone || fullOwnerDoc?.mobile || owner.phone || "");
    if (!registeredPhone) {
      return NextResponse.json(
        { error: "Registered mobile number not found." },
        { status: 400 }
      );
    }

    // Atomically verify and consume the challenge with exact payload binding
    const verifyResult = await verifyAndConsumeBankOtpChallenge(
      primaryOwnerId,
      challengeId,
      otp,
      payload,
      registeredPhone
    );

    if (!verifyResult.success || !verifyResult.challenge) {
      return NextResponse.json(
        {
          error: verifyResult.error || "Verification failed.",
          remainingAttempts: verifyResult.remainingAttempts,
        },
        { status: verifyResult.statusCode || 400 }
      );
    }

    const bankCol = db.collection<OwnerBankAccount>("owner_bank_accounts");

    // Determine account version
    const latestAccount = await bankCol.findOne(
      { ownerId: { $in: canonicalOwnerIds } },
      { sort: { accountVersion: -1 } }
    );
    const newVersion = (latestAccount?.accountVersion || 0) + 1;
    const isReplacement = Boolean(latestAccount && latestAccount.accountStatus === "ACTIVE");

    // If replacing an existing account, supersede previous active account
    if (isReplacement) {
      await bankCol.updateMany(
        { ownerId: { $in: canonicalOwnerIds }, accountStatus: "ACTIVE" },
        { $set: { accountStatus: "REPLACED", updatedAt: new Date() } }
      );
    }

    // Encrypt account number with AES-256-GCM
    const encryptedAccountNumber = encryptAccountNumber(
      accountNumber,
      String(primaryOwnerId),
      newVersion
    );

    const last4 = accountNumber.slice(-4);
    const maskedAccountNumber = "X".repeat(Math.max(4, accountNumber.length - 4)) + last4;
    const now = new Date();

    const newBankAccount: OwnerBankAccount = {
      ownerId: primaryOwnerId,
      accountVersion: newVersion,
      accountHolderName,
      bankName,
      encryptedAccountNumber,
      accountNumberLast4: last4,
      maskedAccountNumber,
      ifscCode,
      mobileAuthorization: {
        verified: true,
        challengeId,
        authorizedPhone: registeredPhone,
        authorizedAt: now,
        payloadDigest: verifyResult.challenge.payloadDigest,
      },
      bankVerification: {
        status: "PENDING",
        provider: "cashfree",
      },
      accountStatus: "ACTIVE",
      createdAt: now,
      updatedAt: now,
    };

    const insertRes = await bankCol.insertOne(newBankAccount);

    // Synchronize phone verification status in owner profile collections
    await Promise.all([
      db.collection("propertyowners").updateMany(
        { _id: { $in: canonicalOwnerIds } },
        { $set: { phoneVerified: true, mobileVerified: true, updatedAt: now } }
      ),
      db.collection("users").updateMany(
        { _id: { $in: canonicalOwnerIds } },
        { $set: { phoneVerified: true, mobileVerified: true, updatedAt: now } }
      ),
    ]);

    // Security notification via the dedicated owner notification transport.
    // (Migrated from the legacy mailbox — do not send duplicates from both.)
    try {
      await emitOwnerBankDetailsChanged(String(primaryOwnerId), {
        bankName,
        maskedAccountNumber,
      });
    } catch (notifyErr) {
      console.error("[BankVerifyOTP] Owner notification emit failed:", notifyErr);
    }

    await logBankAuditEvent(
      primaryOwnerId,
      String(primaryOwnerId),
      isReplacement ? "BANK_ACCOUNT_REPLACED" : "BANK_ACCOUNT_CREATED",
      {
        accountVersion: newVersion,
        bankName,
        maskedAccountNumber,
        ifscCode,
        challengeId,
      },
      insertRes.insertedId,
      newVersion
    );

    const maskedResponse: MaskedBankAccountResponse = {
      id: String(insertRes.insertedId),
      accountHolderName,
      bankName,
      maskedAccountNumber,
      accountNumberLast4: last4,
      ifscCode,
      accountVersion: newVersion,
      accountStatus: "ACTIVE",
      mobileAuthorization: {
        verified: true,
        authorizedAt: now.toISOString(),
        maskedPhone: maskPhoneNumber(registeredPhone),
      },
      bankVerification: {
        status: "PENDING",
        provider: "cashfree",
      },
      createdAt: now.toISOString(),
      updatedAt: now.toISOString(),
    };

    const response = NextResponse.json(
      {
        success: true,
        message: isReplacement
          ? "Settlement bank account replaced successfully."
          : "Settlement bank account registered successfully.",
        bankAccount: maskedResponse,
      },
      { status: 200 }
    );

    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return response;
  } catch (err) {
    console.error("[VERIFY_BANK_OTP] Internal error:", err);
    return NextResponse.json(
      { error: "Internal server error verifying bank authorization." },
      { status: 500 }
    );
  }
}
