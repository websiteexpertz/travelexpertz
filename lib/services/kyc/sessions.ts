/**
 * KYC Verification Session Service
 * Manages cryptographically secure verification sessions, state generation,
 * SHA-256 state hashing, PKCE generation, and atomic session consumption.
 */

import crypto from "crypto";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { KycDocumentType, KycSession } from "./types";
import { logKycAuditEvent } from "./audit";

const SESSION_TTL_MS = 15 * 60 * 1000; // 15 minutes

export function sha256(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function base64UrlEncode(buffer: Buffer): string {
  return buffer
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export interface CreatedSession {
  session: KycSession;
  state: string;
  codeVerifier: string;
  codeChallenge: string;
}

export async function createKycSession(params: {
  canonicalOwnerId: ObjectId;
  documentType: KycDocumentType;
  redirectUri: string;
}): Promise<CreatedSession> {
  const db = await getDb();
  const collection = db.collection<KycSession>("owner_kyc_sessions");

  // 1. Generate 32-byte cryptographic unguessable state
  const rawState = crypto.randomBytes(32).toString("hex");
  const stateHash = sha256(rawState);

  // 2. Generate PKCE code_verifier and code_challenge
  const verifierBuffer = crypto.randomBytes(32);
  const codeVerifier = base64UrlEncode(verifierBuffer);
  const challengeBuffer = crypto.createHash("sha256").update(codeVerifier).digest();
  const codeChallenge = base64UrlEncode(challengeBuffer);

  const sessionId = crypto.randomUUID();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_TTL_MS);

  const sessionDoc: KycSession = {
    sessionId,
    canonicalOwnerId: params.canonicalOwnerId,
    documentType: params.documentType,
    stateHash,
    codeVerifier,
    redirectUri: params.redirectUri,
    status: "ACTIVE",
    expiresAt,
    createdAt: now,
  };

  await collection.insertOne(sessionDoc);

  await logKycAuditEvent({
    canonicalOwnerId: params.canonicalOwnerId,
    event: "KYC_INITIATED",
    provider: "digilocker",
    status: "PENDING",
    documentType: params.documentType,
    metadata: { sessionId },
  });

  return {
    session: sessionDoc,
    state: rawState,
    codeVerifier,
    codeChallenge,
  };
}

/**
 * Validates state, verifies TTL, and claims the session atomically.
 * Prevents replay attacks and duplicate callback execution.
 */
export async function validateAndClaimKycSession(params: {
  rawState: string;
  expectedOwnerId?: ObjectId;
}): Promise<{ valid: boolean; session?: KycSession; error?: string }> {
  if (!params.rawState || params.rawState.trim().length === 0) {
    return { valid: false, error: "Missing state parameter in callback" };
  }

  const db = await getDb();
  const collection = db.collection<KycSession>("owner_kyc_sessions");
  const stateHash = sha256(params.rawState.trim());

  // 1. Find session by stateHash
  const session = await collection.findOne({ stateHash });
  if (!session) {
    return { valid: false, error: "Invalid or unrecognized verification state" };
  }

  // 2. Check if already consumed (replay prevention)
  if (session.status === "CONSUMED") {
    return { valid: false, error: "Verification session has already been processed" };
  }

  // 3. Check expiration
  if (session.status !== "ACTIVE" || new Date() > new Date(session.expiresAt)) {
    await collection.updateOne(
      { _id: session._id },
      { $set: { status: "EXPIRED" } }
    );
    await logKycAuditEvent({
      canonicalOwnerId: session.canonicalOwnerId,
      event: "KYC_SESSION_EXPIRED",
      provider: "digilocker",
      status: "EXPIRED",
      documentType: session.documentType,
    });
    return { valid: false, error: "Verification session has expired. Please initiate again." };
  }

  // 4. Optional owner bind check
  if (
    params.expectedOwnerId &&
    String(session.canonicalOwnerId) !== String(params.expectedOwnerId)
  ) {
    return { valid: false, error: "Cross-owner verification session mismatch" };
  }

  // 5. Atomically claim the session (status: ACTIVE -> CONSUMED)
  const updateResult = await collection.findOneAndUpdate(
    { _id: session._id, status: "ACTIVE" },
    { $set: { status: "CONSUMED", consumedAt: new Date() } },
    { returnDocument: "after" }
  );

  const claimed = (updateResult as { value?: KycSession } | null)?.value || (updateResult as unknown as KycSession);
  if (!claimed || claimed.status !== "CONSUMED") {
    return { valid: false, error: "Verification session was concurrently claimed" };
  }

  return { valid: true, session: claimed };
}
