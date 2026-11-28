import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { OwnerBankAccount } from "@/lib/services/bank/types";
import { getBankVerificationConfig } from "@/lib/services/bank/config";

export const dynamic = "force-dynamic";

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

    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot view bank verification status." },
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

    const config = getBankVerificationConfig();

    const response = NextResponse.json(
      {
        hasActiveAccount: Boolean(activeAccount),
        accountVersion: activeAccount?.accountVersion || null,
        verificationStatus: activeAccount?.bankVerification?.status || "NOT_STARTED",
        provider: activeAccount?.bankVerification?.provider || "cashfree",
        nameAtBank: activeAccount?.bankVerification?.nameAtBank || null,
        verifiedAt: activeAccount?.bankVerification?.verifiedAt
          ? new Date(activeAccount.bankVerification.verifiedAt).toISOString()
          : null,
        remarks: activeAccount?.bankVerification?.remarks || null,
        isProviderConfigured: config.isConfigured,
      },
      { status: 200 }
    );

    response.headers.set("Cache-Control", "private, no-store, max-age=0, must-revalidate");
    return response;
  } catch (err) {
    console.error("[GET_BANK_VERIFICATION_STATUS] Internal error:", err);
    return NextResponse.json(
      { error: "Internal server error retrieving bank verification status." },
      { status: 500 }
    );
  }
}
