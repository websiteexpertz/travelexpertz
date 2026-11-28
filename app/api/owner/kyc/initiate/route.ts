import { NextRequest, NextResponse } from "next/server";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { KycDocumentType } from "@/lib/services/kyc/types";
import { isDigiLockerConfigured, getDigiLockerConfig } from "@/lib/services/kyc/config";
import { recordKycConsent } from "@/lib/services/kyc/consent";
import { createKycSession } from "@/lib/services/kyc/sessions";
import { getActiveKycProvider } from "@/lib/services/kyc/verification";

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

    // Managers cannot initiate identity verification for the primary owner
    if (owner.role === "manager") {
      return NextResponse.json(
        { error: "Forbidden: Property managers cannot initiate identity verification for the primary owner." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const docType = String(body.documentType || "").toLowerCase() as KycDocumentType;

    if (docType !== "pan" && docType !== "aadhaar") {
      return NextResponse.json(
        { error: "Invalid document type. Allowed types are 'pan' or 'aadhaar'." },
        { status: 400 }
      );
    }

    const config = getDigiLockerConfig();
    const isMock = process.env.MOCK_KYC === "true" || process.env.NODE_ENV === "test";

    // Fails closed if DigiLocker live requester credentials are missing and not in mock mode
    if (!isDigiLockerConfigured(config) && !isMock) {
      return NextResponse.json(
        {
          error: "DigiLocker verification is currently unavailable. Official provider credentials have not been configured.",
          isConfigured: false,
        },
        { status: 400 }
      );
    }

    // 1. Record owner consent
    const ipAddress = req.headers.get("x-forwarded-for")?.split(",")[0] || "";
    const userAgent = req.headers.get("user-agent") || "";
    await recordKycConsent({
      canonicalOwnerId: owner.canonicalOwnerIds[0],
      documentType: docType,
      consentGiven: true,
      ipAddress,
      userAgent,
    });

    // 2. Establish verification session
    const callbackUri =
      config.redirectUri ||
      `${new URL(req.url).origin}/api/owner/kyc/callback`;

    const { session, state, codeChallenge } = await createKycSession({
      canonicalOwnerId: owner.canonicalOwnerIds[0],
      documentType: docType,
      redirectUri: callbackUri,
    });

    // 3. Generate authorization URL
    const provider = getActiveKycProvider(isMock);
    const redirectUrl = provider.getAuthorizationUrl({
      state,
      codeChallenge,
      documentType: docType,
      redirectUri: callbackUri,
    });

    return NextResponse.json(
      {
        success: true,
        redirectUrl,
        sessionId: session.sessionId,
        documentType: docType,
      },
      { status: 200 }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to initiate KYC verification";
    console.error("Error initiating KYC:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
