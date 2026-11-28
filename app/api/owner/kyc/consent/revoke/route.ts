import { NextRequest, NextResponse } from "next/server";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { KycDocumentType } from "@/lib/services/kyc/types";
import { revokeKycConsent } from "@/lib/services/kyc/consent";
import { synchronizeOwnerKycBadge } from "@/lib/services/kyc/verification";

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
    const body = await req.json();
    const docType = String(body.documentType || "").toLowerCase() as KycDocumentType;

    if (docType !== "pan" && docType !== "aadhaar") {
      return NextResponse.json(
        { error: "Invalid document type. Allowed types are 'pan' or 'aadhaar'." },
        { status: 400 }
      );
    }

    await revokeKycConsent(owner.canonicalOwnerIds[0], docType);
    await synchronizeOwnerKycBadge(owner.canonicalOwnerIds);

    return NextResponse.json(
      {
        success: true,
        message: `Consent and verification for ${docType.toUpperCase()} have been revoked.`,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to revoke KYC consent";
    console.error("Error revoking KYC consent:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
