import { NextRequest, NextResponse } from "next/server";
import crypto from "crypto";
import { getDb } from "@/lib/db";
import { validateAndClaimKycSession } from "@/lib/services/kyc/sessions";
import {
  getActiveKycProvider,
  matchOwnerIdentity,
  synchronizeOwnerKycBadge,
} from "@/lib/services/kyc/verification";
import { logKycAuditEvent } from "@/lib/services/kyc/audit";
import { KycVerificationRecord, KycVerificationStatus } from "@/lib/services/kyc/types";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  return handleCallback(req);
}

export async function POST(req: NextRequest) {
  return handleCallback(req);
}

async function handleCallback(req: NextRequest) {
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const providerError =
    url.searchParams.get("error") || url.searchParams.get("error_description");
  const isJson = req.headers.get("accept")?.includes("application/json");

  const baseUrl = `${url.origin}/owner/profile?tab=kyc`;

  // 1. Check for provider-level authorization error (e.g., owner clicked Cancel on DigiLocker)
  if (providerError) {
    let failStatus: KycVerificationStatus = "FAILED";
    if (
      providerError.toLowerCase().includes("denied") ||
      providerError.toLowerCase().includes("cancel")
    ) {
      failStatus = "CONSENT_DENIED";
    }

    if (state) {
      const claim = await validateAndClaimKycSession({ rawState: state });
      if (claim.valid && claim.session) {
        const db = await getDb();
        const kycCol = db.collection<KycVerificationRecord>("owner_kyc_verifications");
        await kycCol.updateOne(
          {
            canonicalOwnerId: claim.session.canonicalOwnerId,
            documentType: claim.session.documentType,
          },
          {
            $set: {
              canonicalOwnerId: claim.session.canonicalOwnerId,
              documentType: claim.session.documentType,
              provider: "digilocker",
              status: failStatus,
              maskedIdentifier: "",
              reviewReason: providerError,
              auditRef: crypto.randomUUID(),
              updatedAt: new Date(),
            },
            $setOnInsert: { createdAt: new Date() },
          },
          { upsert: true }
        );

        await logKycAuditEvent({
          canonicalOwnerId: claim.session.canonicalOwnerId,
          event: failStatus === "CONSENT_DENIED" ? "KYC_CONSENT_DENIED" : "KYC_FAILED",
          provider: "digilocker",
          status: failStatus,
          documentType: claim.session.documentType,
          metadata: { providerError },
        });
      }
    }

    if (isJson) {
      return NextResponse.json({ error: providerError, status: failStatus }, { status: 400 });
    }
    return NextResponse.redirect(`${baseUrl}&error=${encodeURIComponent(providerError)}`);
  }

  // 2. Validate parameters
  if (!code || !state) {
    if (isJson) {
      return NextResponse.json(
        { error: "Missing authorization code or state parameter" },
        { status: 400 }
      );
    }
    return NextResponse.redirect(`${baseUrl}&error=missing_parameters`);
  }

  // 3. Validate and atomically claim verification session (replay attack prevention)
  const sessionClaim = await validateAndClaimKycSession({ rawState: state });
  if (!sessionClaim.valid || !sessionClaim.session) {
    const errorMsg = sessionClaim.error || "Invalid or expired session";
    if (isJson) {
      return NextResponse.json({ error: errorMsg }, { status: 400 });
    }
    return NextResponse.redirect(`${baseUrl}&error=${encodeURIComponent(errorMsg)}`);
  }

  const session = sessionClaim.session;
  const isMock = process.env.MOCK_KYC === "true" || process.env.NODE_ENV === "test";
  const provider = getActiveKycProvider(isMock);

  try {
    // 4. Server-side token exchange (Tokens are NEVER sent to the client browser)
    const tokenResult = await provider.exchangeCodeForToken({
      code,
      codeVerifier: session.codeVerifier,
      redirectUri: session.redirectUri,
    });

    if (!tokenResult.accessToken || tokenResult.error) {
      const err = tokenResult.error || "Token exchange failed";
      await logKycAuditEvent({
        canonicalOwnerId: session.canonicalOwnerId,
        event: "KYC_FAILED",
        provider: provider.name,
        status: "FAILED",
        documentType: session.documentType,
        metadata: { step: "token_exchange", error: err },
      });

      if (isJson) return NextResponse.json({ error: err }, { status: 400 });
      return NextResponse.redirect(`${baseUrl}&error=${encodeURIComponent(err)}`);
    }

    await logKycAuditEvent({
      canonicalOwnerId: session.canonicalOwnerId,
      event: "KYC_TOKEN_EXCHANGED",
      provider: provider.name,
      status: "PENDING",
      documentType: session.documentType,
    });

    // 5. Fetch and verify issued document from DigiLocker
    const docResult = await provider.fetchAndVerifyDocument({
      accessToken: tokenResult.accessToken,
      documentType: session.documentType,
    });

    if (!docResult.success || docResult.error) {
      const err = docResult.error || "Failed to retrieve verified document";
      await logKycAuditEvent({
        canonicalOwnerId: session.canonicalOwnerId,
        event: "KYC_FAILED",
        provider: provider.name,
        status: "FAILED",
        documentType: session.documentType,
        metadata: { step: "document_fetch", error: err },
      });

      if (isJson) return NextResponse.json({ error: err }, { status: 400 });
      return NextResponse.redirect(`${baseUrl}&error=${encodeURIComponent(err)}`);
    }

    await logKycAuditEvent({
      canonicalOwnerId: session.canonicalOwnerId,
      event: "KYC_DOCUMENT_FETCHED",
      provider: provider.name,
      status: "PENDING",
      documentType: session.documentType,
    });

    // 6. Identity Matching against Owner Record
    const db = await getDb();
    const propertyOwnersCol = db.collection("propertyowners");
    const usersCol = db.collection("users");

    let ownerDoc = await propertyOwnersCol.findOne({ _id: session.canonicalOwnerId });
    if (!ownerDoc) {
      ownerDoc = await usersCol.findOne({ _id: session.canonicalOwnerId });
    }

    const registeredName = String(
      ownerDoc?.fullName || ownerDoc?.ownerName || ownerDoc?.name || ""
    );

    const matchResult = matchOwnerIdentity(registeredName, docResult.verifiedName);

    let finalStatus: KycVerificationStatus = "VERIFIED";
    if (!matchResult.match) {
      finalStatus = matchResult.reviewRequired ? "REVIEW_REQUIRED" : "FAILED";
    }

    const auditRef = crypto.randomUUID();
    const now = new Date();

    const verificationRecord: KycVerificationRecord = {
      canonicalOwnerId: session.canonicalOwnerId,
      documentType: session.documentType,
      provider: provider.name as KycVerificationRecord["provider"],
      status: finalStatus,
      maskedIdentifier: docResult.maskedIdentifier,
      verifiedName: docResult.verifiedName,
      dob: docResult.dob,
      verifiedAt: finalStatus === "VERIFIED" ? now : undefined,
      matchScore: matchResult.score,
      reviewReason: matchResult.reason,
      auditRef,
      createdAt: now,
      updatedAt: now,
    };

    // Upsert verification record
    const kycCol = db.collection<KycVerificationRecord>("owner_kyc_verifications");
    await kycCol.updateOne(
      {
        canonicalOwnerId: session.canonicalOwnerId,
        documentType: session.documentType,
      },
      {
        $set: {
          status: finalStatus,
          provider: verificationRecord.provider,
          maskedIdentifier: verificationRecord.maskedIdentifier,
          verifiedName: verificationRecord.verifiedName,
          dob: verificationRecord.dob,
          verifiedAt: verificationRecord.verifiedAt,
          matchScore: verificationRecord.matchScore,
          reviewReason: verificationRecord.reviewReason,
          auditRef: verificationRecord.auditRef,
          updatedAt: now,
        },
        $setOnInsert: {
          canonicalOwnerId: session.canonicalOwnerId,
          documentType: session.documentType,
          createdAt: now,
        },
      },
      { upsert: true }
    );

    await logKycAuditEvent({
      canonicalOwnerId: session.canonicalOwnerId,
      event:
        finalStatus === "VERIFIED"
          ? "KYC_VERIFIED"
          : finalStatus === "REVIEW_REQUIRED"
          ? "KYC_REVIEW_REQUIRED"
          : "KYC_FAILED",
      provider: provider.name,
      status: finalStatus,
      documentType: session.documentType,
      metadata: { matchScore: matchResult.score },
    });

    // 7. Synchronize overall owner verification status
    await synchronizeOwnerKycBadge([session.canonicalOwnerId]);

    if (isJson) {
      return NextResponse.json(
        {
          success: true,
          status: finalStatus,
          documentType: session.documentType,
          maskedIdentifier: docResult.maskedIdentifier,
        },
        { status: 200 }
      );
    }

    return NextResponse.redirect(
      `${baseUrl}&status=${finalStatus.toLowerCase()}&docType=${session.documentType}`
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Internal callback processing error";
    console.error("KYC Callback Exception:", error);
    if (isJson) {
      return NextResponse.json({ error: message }, { status: 500 });
    }
    return NextResponse.redirect(`${baseUrl}&error=${encodeURIComponent(message)}`);
  }
}
