import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { BankInputPayload } from "@/lib/services/bank/types";
import { getSmsConfig } from "@/lib/services/bank/config";
import { createBankOtpChallenge } from "@/lib/services/bank/otp";
import { maskPhoneNumber } from "@/lib/services/owner-profile";

export const dynamic = "force-dynamic";

const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const ACCOUNT_NUMBER_REGEX = /^\d{6,20}$/;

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

    // Managers cannot register or change bank settlement accounts
    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot register or modify bank settlement accounts." },
        { status: 403 }
      );
    }

    const body = await req.json();

    const accountHolderName = String(body.accountHolderName || "").trim();
    const bankName = String(body.bankName || "").trim();
    const accountNumber = String(body.accountNumber || "").trim();
    const confirmAccountNumber = String(body.confirmAccountNumber || "").trim();
    const ifscCode = String(body.ifscCode || "").trim().toUpperCase();

    // 1. Mandatory field validation
    if (!accountHolderName || accountHolderName.length < 2) {
      return NextResponse.json(
        { error: "Account holder name is required (minimum 2 characters)." },
        { status: 400 }
      );
    }

    if (!bankName || bankName.length < 2) {
      return NextResponse.json(
        { error: "Bank name is required (minimum 2 characters)." },
        { status: 400 }
      );
    }

    if (!accountNumber || !ACCOUNT_NUMBER_REGEX.test(accountNumber)) {
      return NextResponse.json(
        { error: "Invalid account number. Account number must be 6 to 20 digits." },
        { status: 400 }
      );
    }

    if (!confirmAccountNumber || confirmAccountNumber !== accountNumber) {
      return NextResponse.json(
        { error: "Account number confirmation does not match entered account number." },
        { status: 400 }
      );
    }

    if (!ifscCode || !IFSC_REGEX.test(ifscCode)) {
      return NextResponse.json(
        { error: "Invalid IFSC code format. IFSC must be 11 characters (e.g. HDFC0001234)." },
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

    // 2. Fetch authoritative registered phone number from owner document
    const db = await getDb();
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const fullOwnerDoc = (await db.collection("propertyowners").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null || (await db.collection("users").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null;

    const registeredPhone = String(fullOwnerDoc?.phone || fullOwnerDoc?.mobile || owner.phone || "");
    if (!registeredPhone || registeredPhone.replace(/\D/g, "").length < 10) {
      return NextResponse.json(
        { error: "No registered phone number found on your account. Please update your phone number in Personal Details before proceeding." },
        { status: 400 }
      );
    }

    // 3. Fail-closed check: SMS provider readiness
    const smsConfig = getSmsConfig();
    const isMock = process.env.MOCK_SMS === "true" || process.env.NODE_ENV === "test";
    if (!smsConfig.isConfigured && !isMock) {
      return NextResponse.json(
        {
          error: "SMS verification service is currently unavailable. Provider credentials have not been configured.",
          isConfigured: false,
        },
        { status: 503 }
      );
    }

    // Determine purpose: registration vs change
    const existingBank = await db.collection("owner_bank_accounts").findOne({
      ownerId: { $in: canonicalOwnerIds },
      accountStatus: "ACTIVE",
    });
    const purpose = existingBank ? "BANK_ACCOUNT_CHANGE" : "BANK_ACCOUNT_REGISTRATION";

    // 4. Create and dispatch challenge
    const result = await createBankOtpChallenge(
      owner.canonicalOwnerIds[0],
      registeredPhone,
      maskPhoneNumber(registeredPhone),
      payload,
      purpose
    );

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Failed to create verification challenge." },
        { status: result.statusCode || 400 }
      );
    }

    const response = NextResponse.json(
      {
        success: true,
        challengeId: result.challengeId,
        maskedPhone: maskPhoneNumber(registeredPhone),
        resendAfterSeconds: result.resendAfterSeconds || 60,
        expiresInSeconds: result.expiresInSeconds || 300,
        purpose,
      },
      { status: 200 }
    );

    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return response;
  } catch (err) {
    console.error("[REQUEST_BANK_OTP] Internal error:", err);
    return NextResponse.json(
      { error: "Internal server error requesting bank authorization code." },
      { status: 500 }
    );
  }
}
