import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { OwnerBankAccount, MaskedBankAccountResponse } from "@/lib/services/bank/types";
import { getSmsConfig, getBankVerificationConfig } from "@/lib/services/bank/config";
import { maskPhoneNumber } from "@/lib/services/owner-profile";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/bank-account
 * Returns authorized, masked settlement bank account details for the authenticated property owner.
 * Strictly forbids manager roles and redacts all sensitive fields.
 */
export async function GET(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;

    // Managers cannot view or manage bank accounts
    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot access bank settlement records." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const bankCol = db.collection<OwnerBankAccount>("owner_bank_accounts");

    const canonicalOwnerIds = owner.canonicalOwnerIds;

    const activeAccount = await bankCol.findOne(
      {
        ownerId: { $in: canonicalOwnerIds },
        accountStatus: "ACTIVE",
      },
      { sort: { accountVersion: -1 } }
    );

    const smsConfig = getSmsConfig();
    const bankVerifConfig = getBankVerificationConfig();

    let maskedAccount: MaskedBankAccountResponse | null = null;
    if (activeAccount) {
      maskedAccount = {
        id: String(activeAccount._id),
        accountHolderName: activeAccount.accountHolderName,
        bankName: activeAccount.bankName,
        maskedAccountNumber: activeAccount.maskedAccountNumber,
        accountNumberLast4: activeAccount.accountNumberLast4,
        ifscCode: activeAccount.ifscCode,
        accountVersion: activeAccount.accountVersion,
        accountStatus: activeAccount.accountStatus,
        mobileAuthorization: {
          verified: activeAccount.mobileAuthorization?.verified ?? true,
          authorizedAt: activeAccount.mobileAuthorization?.authorizedAt
            ? new Date(activeAccount.mobileAuthorization.authorizedAt).toISOString()
            : new Date(activeAccount.createdAt).toISOString(),
          maskedPhone: maskPhoneNumber(activeAccount.mobileAuthorization?.authorizedPhone || owner.phone || ""),
        },
        bankVerification: {
          status: activeAccount.bankVerification?.status || "PENDING",
          provider: activeAccount.bankVerification?.provider || "cashfree",
          nameAtBank: activeAccount.bankVerification?.nameAtBank,
          verifiedAt: activeAccount.bankVerification?.verifiedAt
            ? new Date(activeAccount.bankVerification.verifiedAt).toISOString()
            : undefined,
          remarks: activeAccount.bankVerification?.remarks,
        },
        createdAt: new Date(activeAccount.createdAt).toISOString(),
        updatedAt: new Date(activeAccount.updatedAt).toISOString(),
      };
    }

    const fullOwnerDoc = (await db.collection("propertyowners").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null || (await db.collection("users").findOne({
      _id: { $in: canonicalOwnerIds },
    })) as Record<string, unknown> | null;

    const registeredPhone = String(fullOwnerDoc?.phone || fullOwnerDoc?.mobile || owner.phone || "");
    const isPhoneVerified = Boolean(
      fullOwnerDoc?.phoneVerified === true ||
      fullOwnerDoc?.mobileVerified === true ||
      activeAccount
    );

    const response = NextResponse.json(
      {
        hasSavedAccount: Boolean(activeAccount),
        bankAccount: maskedAccount,
        ownerPhone: maskPhoneNumber(registeredPhone),
        rawPhoneAvailable: Boolean(registeredPhone && registeredPhone.length >= 10),
        isPhoneVerified,
        providers: {
          sms: {
            isConfigured: smsConfig.isConfigured,
            provider: smsConfig.provider || "unconfigured",
          },
          bankVerification: {
            isConfigured: bankVerifConfig.isConfigured,
            provider: bankVerifConfig.provider || "cashfree",
            env: bankVerifConfig.env,
          },
        },
      },
      { status: 200 }
    );

    // Private no-store headers to prevent caching sensitive bank information
    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return response;
  } catch (err) {
    console.error("[GET_BANK_ACCOUNT] Internal error:", err);
    return NextResponse.json(
      { error: "Internal server error retrieving bank account." },
      { status: 500 }
    );
  }
}
