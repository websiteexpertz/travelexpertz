import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { OwnerBankAccount } from "@/lib/services/bank/types";
import { getBankVerificationConfig } from "@/lib/services/bank/config";
import { decryptAccountNumber } from "@/lib/services/bank/encryption";
import { executeCashfreeBankVerification } from "@/lib/services/bank/cashfree";
import { evaluateBankNameMatch } from "@/lib/services/bank/verification";
import { logBankAuditEvent } from "@/lib/services/bank/audit";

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

    // Managers cannot trigger bank ownership verification
    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot trigger bank verification." },
        { status: 403 }
      );
    }

    const db = await getDb();
    const bankCol = db.collection<OwnerBankAccount>("owner_bank_accounts");
    const canonicalOwnerIds = owner.canonicalOwnerIds;

    const activeAccount = await bankCol.findOne({
      ownerId: { $in: canonicalOwnerIds },
      accountStatus: "ACTIVE",
    });

    if (!activeAccount) {
      return NextResponse.json(
        { error: "No active bank account found. Please register bank details first." },
        { status: 404 }
      );
    }

    const config = getBankVerificationConfig();
    const isMock = process.env.MOCK_BANK_VERIFICATION === "true" || process.env.NODE_ENV === "test";

    // Fail closed if provider is not configured and not in test/mock mode
    if (!config.isConfigured && !isMock) {
      return NextResponse.json(
        {
          error: "Cashfree Bank Verification service is currently unavailable. Provider credentials have not been configured.",
          isConfigured: false,
        },
        { status: 503 }
      );
    }

    // Decrypt account number for provider API verification
    let plaintextAccountNumber: string;
    try {
      plaintextAccountNumber = decryptAccountNumber(
        activeAccount.encryptedAccountNumber,
        String(activeAccount.ownerId),
        activeAccount.accountVersion
      );
    } catch (decryptErr) {
      console.error("[BANK_VERIFY] Failed to decrypt account number:", decryptErr);
      return NextResponse.json(
        { error: "Failed to decrypt settlement account number for verification." },
        { status: 500 }
      );
    }

    await logBankAuditEvent(
      activeAccount.ownerId,
      String(owner.canonicalOwnerIds[0]),
      "OWNERSHIP_VERIFICATION_INITIATED",
      {
        accountVersion: activeAccount.accountVersion,
        bankName: activeAccount.bankName,
      },
      activeAccount._id,
      activeAccount.accountVersion
    );

    // Call Cashfree Secure ID bank account verification API
    const verifResult = await executeCashfreeBankVerification({
      name: activeAccount.accountHolderName,
      phone: activeAccount.mobileAuthorization.authorizedPhone,
      bank_account: plaintextAccountNumber,
      ifsc: activeAccount.ifscCode,
    });

    const now = new Date();

    if (!verifResult.accountValid) {
      const updatedStatus = "FAILED";
      await bankCol.updateOne(
        { _id: activeAccount._id },
        {
          $set: {
            "bankVerification.status": updatedStatus,
            "bankVerification.failureReason": verifResult.failureReason || "Account validation failed at bank.",
            "bankVerification.verifiedAt": now,
            updatedAt: now,
          },
        }
      );

      await logBankAuditEvent(
        activeAccount.ownerId,
        String(owner.canonicalOwnerIds[0]),
        "VERIFICATION_FAILED",
        {
          failureReason: verifResult.failureReason,
        },
        activeAccount._id,
        activeAccount.accountVersion
      );

      return NextResponse.json(
        {
          success: false,
          status: updatedStatus,
          message: verifResult.failureReason || "Bank account validation failed.",
        },
        { status: 400 }
      );
    }

    // Evaluate account holder name match
    const nameAtBank = verifResult.nameAtBank || activeAccount.accountHolderName;
    const nameMatch = evaluateBankNameMatch(nameAtBank, owner.ownerName, owner.businessName);

    await bankCol.updateOne(
      { _id: activeAccount._id },
      {
        $set: {
          "bankVerification.status": nameMatch.status,
          "bankVerification.nameAtBank": nameAtBank,
          "bankVerification.nameMatchScore": nameMatch.score,
          "bankVerification.nameMatchResult": verifResult.nameMatchResult || (nameMatch.status === "VERIFIED" ? "DIRECT_MATCH" : "PARTIAL_MATCH"),
          "bankVerification.referenceId": verifResult.referenceId,
          "bankVerification.utr": verifResult.utr,
          "bankVerification.verifiedAt": now,
          "bankVerification.remarks": nameMatch.remarks,
          updatedAt: now,
        },
      }
    );

    await logBankAuditEvent(
      activeAccount.ownerId,
      String(owner.canonicalOwnerIds[0]),
      nameMatch.status === "VERIFIED" ? "OWNERSHIP_VERIFICATION_COMPLETED" : "REVIEW_REQUIRED",
      {
        status: nameMatch.status,
        nameAtBank,
        score: nameMatch.score,
        matchType: nameMatch.matchType,
        remarks: nameMatch.remarks,
      },
      activeAccount._id,
      activeAccount.accountVersion
    );

    const response = NextResponse.json(
      {
        success: true,
        status: nameMatch.status,
        nameAtBank,
        remarks: nameMatch.remarks,
        verifiedAt: now.toISOString(),
      },
      { status: 200 }
    );

    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return response;
  } catch (err) {
    console.error("[VERIFY_BANK_OWNERSHIP] Internal error:", err);
    return NextResponse.json(
      { error: "Internal server error verifying bank account ownership." },
      { status: 500 }
    );
  }
}
