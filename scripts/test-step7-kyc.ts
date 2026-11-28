/**
 * Comprehensive Step 7 Test Suite: DigiLocker KYC & Owner Identity Verification
 * Validates:
 * 1. Owner authorization & manager permission restrictions
 * 2. Unconfigured provider state & fail-closed security
 * 3. Cryptographic session creation, state hashing & PKCE parameters
 * 4. Atomic callback consumption & replay attack prevention
 * 5. Document verification & identity name matching algorithms
 * 6. Consent recording, audit logging & consent revocation
 * 7. Overall KYC badge synchronization & data protection
 */

import assert from "assert";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
process.env.JWT_SECRET = "test_jwt_secret_step7_key_67890";
process.env.MONGODB_URI = "mock://test";
process.env.MOCK_KYC = "true";

// Mock Database Infrastructure
class MockCollection {
  public docs: Map<string, any> = new Map();

  async findOne(query: any) {
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) {
        return JSON.parse(JSON.stringify(doc));
      }
    }
    return null;
  }

  find(query: any = {}) {
    const matched: any[] = [];
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) {
        matched.push(JSON.parse(JSON.stringify(doc)));
      }
    }

    const cursor: any = {
      project: () => cursor,
      sort: () => cursor,
      skip: () => cursor,
      limit: (n: number) => {
        cursor._limit = n;
        return cursor;
      },
      toArray: async () => {
        if (cursor._limit !== undefined) {
          return matched.slice(0, cursor._limit);
        }
        return matched;
      },
    };
    return cursor;
  }

  async insertOne(doc: any) {
    const _id = doc._id || new ObjectId();
    const stored = { ...doc, _id };
    this.docs.set(String(_id), stored);
    return { insertedId: _id, acknowledged: true };
  }

  async updateOne(filter: any, update: any, options: any = {}) {
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, filter)) {
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$unset) {
          for (const k of Object.keys(update.$unset)) {
            delete doc[k];
          }
        }
        return { matchedCount: 1, modifiedCount: 1, acknowledged: true };
      }
    }
    if (options.upsert) {
      const newDoc: any = {};
      if (update.$setOnInsert) Object.assign(newDoc, update.$setOnInsert);
      if (update.$set) Object.assign(newDoc, update.$set);
      return this.insertOne(newDoc);
    }
    return { matchedCount: 0, modifiedCount: 0, acknowledged: true };
  }

  async updateMany(filter: any, update: any) {
    let count = 0;
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, filter)) {
        if (update.$set) Object.assign(doc, update.$set);
        if (update.$unset) {
          for (const k of Object.keys(update.$unset)) {
            delete doc[k];
          }
        }
        count++;
      }
    }
    return { matchedCount: count, modifiedCount: count, acknowledged: true };
  }

  async findOneAndUpdate(filter: any, update: any, options: any = {}) {
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, filter)) {
        const old = JSON.parse(JSON.stringify(doc));
        if (update.$set) Object.assign(doc, update.$set);
        return { value: options.returnDocument === "after" ? JSON.parse(JSON.stringify(doc)) : old };
      }
    }
    return { value: null };
  }

  async deleteOne(filter: any) {
    for (const [id, doc] of this.docs.entries()) {
      if (this.matchesQuery(doc, filter)) {
        this.docs.delete(id);
        return { deletedCount: 1, acknowledged: true };
      }
    }
    return { deletedCount: 0, acknowledged: true };
  }

  private matchesQuery(doc: any, query: any): boolean {
    for (const [key, val] of Object.entries(query)) {
      if (key === "$in" || key === "$or") {
        if (key === "$or" && Array.isArray(val)) {
          const matchAny = val.some((subQ) => this.matchesQuery(doc, subQ));
          if (!matchAny) return false;
        }
        continue;
      }

      if (val && typeof val === "object" && "$in" in val) {
        const inArr = (val as any).$in as any[];
        const docVal = doc[key];
        const match = inArr.some((item) => {
          if (docVal instanceof ObjectId || item instanceof ObjectId) {
            return String(docVal) === String(item);
          }
          return docVal === item;
        });
        if (!match) return false;
        continue;
      }

      if ((doc[key] instanceof ObjectId || val instanceof ObjectId) && doc[key] && val) {
        if (String(doc[key]) !== String(val)) return false;
        continue;
      }

      if (doc[key] !== val) {
        return false;
      }
    }
    return true;
  }
}

const mockDbState = {
  propertyowners: new MockCollection(),
  users: new MockCollection(),
  owner_kyc_verifications: new MockCollection(),
  owner_kyc_sessions: new MockCollection(),
  owner_kyc_consents: new MockCollection(),
  owner_kyc_audit_logs: new MockCollection(),
};

// Wire Mock Database
const dbModule = require("@/lib/db");
dbModule.getDb = async () => ({
  collection: (name: string) => {
    if (name === "propertyowners") return mockDbState.propertyowners;
    if (name === "users") return mockDbState.users;
    if (name === "owner_kyc_verifications") return mockDbState.owner_kyc_verifications;
    if (name === "owner_kyc_sessions") return mockDbState.owner_kyc_sessions;
    if (name === "owner_kyc_consents") return mockDbState.owner_kyc_consents;
    if (name === "owner_kyc_audit_logs") return mockDbState.owner_kyc_audit_logs;
    return new MockCollection();
  },
});

// Import APIs and services to test
const { GET: getKycStatus } = require("@/app/api/owner/kyc/status/route");
const { POST: initiateKyc } = require("@/app/api/owner/kyc/initiate/route");
const { GET: kycCallbackGet, POST: kycCallbackPost } = require("@/app/api/owner/kyc/callback/route");
const { POST: revokeConsent } = require("@/app/api/owner/kyc/consent/revoke/route");
const {
  matchOwnerIdentity,
  normalizeNameForMatch,
} = require("@/lib/services/kyc/verification");
const { maskPan, maskAadhaar } = require("@/lib/services/kyc/digilocker");
const { isDigiLockerConfigured } = require("@/lib/services/kyc/config");
const { createKycSession, validateAndClaimKycSession } = require("@/lib/services/kyc/sessions");

// Test Fixtures
const owner1Id = new ObjectId();
const managerId = new ObjectId();

const owner1Token = jwt.sign(
  { userId: String(owner1Id), email: "ramesh@example.com", role: "owner" },
  process.env.JWT_SECRET!
);

const managerToken = jwt.sign(
  { userId: String(managerId), email: "manager@example.com", role: "manager" },
  process.env.JWT_SECRET!
);

function makeReq(
  url: string,
  token: string | null,
  method = "GET",
  body?: any,
  headersOverride: Record<string, string> = {}
): NextRequest {
  const headers: Record<string, string> = { ...headersOverride };
  if (token) headers["authorization"] = `Bearer ${token}`;
  if (body) headers["content-type"] = "application/json";

  const init: any = {
    method,
    headers,
  };
  if (body) {
    init.body = JSON.stringify(body);
  }

  return new NextRequest(new URL(url, "http://localhost:3000"), init);
}

async function resetDb() {
  mockDbState.propertyowners.docs.clear();
  mockDbState.users.docs.clear();
  mockDbState.owner_kyc_verifications.docs.clear();
  mockDbState.owner_kyc_sessions.docs.clear();
  mockDbState.owner_kyc_consents.docs.clear();
  mockDbState.owner_kyc_audit_logs.docs.clear();

  // Seed Owner 1
  await mockDbState.propertyowners.insertOne({
    _id: owner1Id,
    email: "ramesh@example.com",
    ownerName: "Ramesh Chandra Sharma",
    fullName: "Ramesh Chandra Sharma",
    phone: "9876543210",
    verified: false,
    kycVerified: false,
    active: true,
  });

  // Seed Manager
  await mockDbState.users.insertOne({
    _id: managerId,
    email: "manager@example.com",
    name: "Front Desk Manager",
    role: "manager",
    active: true,
  });
}

async function runTestSuite() {
  console.log("=======================================================");
  console.log("   STEP 7 TEST SUITE: DIGILOCKER KYC & VERIFICATION   ");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void> | void) {
    try {
      await fn();
      console.log(`  [PASS] Test ${passed + failed + 1}: ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] Test ${passed + failed + 1}: ${name}`);
      console.error(`         ${err.message}\n`);
      failed++;
    }
  }

  await resetDb();

  // ---------------------------------------------------------------------------
  // SECTION 1: AUTHENTICATION & ACCESS CONTROL
  // ---------------------------------------------------------------------------
  console.log("--- Section 1: Authentication & Access Control ---");

  await test("Reject unauthenticated KYC status request with 401", async () => {
    const req = makeReq("/api/owner/kyc/status", null);
    const res = await getKycStatus(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Reject unauthenticated KYC initiate request with 401", async () => {
    const req = makeReq("/api/owner/kyc/initiate", null, "POST", { documentType: "pan" });
    const res = await initiateKyc(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Manager permission restriction: Manager cannot initiate primary owner KYC (403)", async () => {
    const req = makeReq("/api/owner/kyc/initiate", managerToken, "POST", { documentType: "pan" });
    const res = await initiateKyc(req);
    assert.strictEqual(res.status, 403);
    const data = await res.json();
    assert(data.error.includes("Property managers cannot initiate"));
  });

  await test("Reject unsupported document type with 400", async () => {
    const req = makeReq("/api/owner/kyc/initiate", owner1Token, "POST", { documentType: "passport" });
    const res = await initiateKyc(req);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error.includes("Allowed types are 'pan' or 'aadhaar'"));
  });

  // ---------------------------------------------------------------------------
  // SECTION 2: CONFIGURATION & READINESS CHECKS
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 2: Configuration & Readiness Checks ---");

  await test("isDigiLockerConfigured returns false when credentials are empty", () => {
    const notConfigured = isDigiLockerConfigured({
      enabled: true,
      clientId: "",
      clientSecret: "",
      redirectUri: "https://www.yatraexpertz.com/api/owner/kyc/callback",
      environment: "production",
      authorizeUrl: "",
      tokenUrl: "",
      userUrl: "",
      documentUrl: "",
    });
    assert.strictEqual(notConfigured, false);
  });

  await test("Fail-closed: Initiate rejects live verification when credentials missing and not in mock mode", async () => {
    const origMock = process.env.MOCK_KYC;
    const origNodeEnv = process.env.NODE_ENV;
    try {
      delete process.env.MOCK_KYC;
      (process.env as Record<string, string | undefined>).NODE_ENV = "production";
      const req = makeReq("/api/owner/kyc/initiate", owner1Token, "POST", { documentType: "pan" });
      const res = await initiateKyc(req);
      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert(data.error.includes("currently unavailable"));
      assert.strictEqual(data.isConfigured, false);
    } finally {
      process.env.MOCK_KYC = origMock;
      (process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv;
    }
  });

  await test("KYC Status returns structured document state and counts", async () => {
    const req = makeReq("/api/owner/kyc/status", owner1Token);
    const res = await getKycStatus(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(typeof data.verifiedCount, "number");
    assert.strictEqual(data.totalDocuments, 2);
    assert(data.documents.pan !== undefined);
    assert(data.documents.aadhaar !== undefined);
  });

  // ---------------------------------------------------------------------------
  // SECTION 3: VERIFICATION SESSIONS & SECURITY
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 3: Verification Sessions & Security ---");

  await test("Create secure session with 32-byte state and PKCE parameters", async () => {
    const created = await createKycSession({
      canonicalOwnerId: owner1Id,
      documentType: "pan",
      redirectUri: "https://www.yatraexpertz.com/api/owner/kyc/callback",
    });

    assert(created.state.length >= 64); // 32 bytes hex
    assert(created.codeVerifier.length >= 43); // PKCE base64url
    assert(created.codeChallenge.length >= 43);
    assert.strictEqual(created.session.documentType, "pan");
    assert.strictEqual(created.session.status, "ACTIVE");

    // Check session stored in DB
    const stored = await mockDbState.owner_kyc_sessions.findOne({ sessionId: created.session.sessionId });
    assert.strictEqual(stored.sessionId, created.session.sessionId);
    assert.strictEqual(stored.status, "ACTIVE");
  });

  await test("Reject callback with invalid or tampered state", async () => {
    const claim = await validateAndClaimKycSession({ rawState: "tampered_non_existent_state" });
    assert.strictEqual(claim.valid, false);
    assert(claim.error!.includes("Invalid or unrecognized"));
  });

  await test("Atomic claim: Prevents replay attack (second claim fails)", async () => {
    const created = await createKycSession({
      canonicalOwnerId: owner1Id,
      documentType: "aadhaar",
      redirectUri: "https://www.yatraexpertz.com/api/owner/kyc/callback",
    });

    // First claim succeeds
    const firstClaim = await validateAndClaimKycSession({ rawState: created.state });
    assert.strictEqual(firstClaim.valid, true);
    assert.strictEqual(firstClaim.session!.status, "CONSUMED");

    // Second claim with identical state fails
    const secondClaim = await validateAndClaimKycSession({ rawState: created.state });
    assert.strictEqual(secondClaim.valid, false);
    assert(secondClaim.error!.includes("already been processed"));
  });

  await test("Reject expired session when TTL has lapsed", async () => {
    const expiredState = "expired_raw_state_hex_string_12345";
    const crypto = require("crypto");
    const stateHash = crypto.createHash("sha256").update(expiredState).digest("hex");

    await mockDbState.owner_kyc_sessions.insertOne({
      sessionId: "session-expired",
      canonicalOwnerId: owner1Id,
      documentType: "pan",
      stateHash,
      status: "ACTIVE",
      expiresAt: new Date(Date.now() - 60000), // 1 minute in the past
      createdAt: new Date(Date.now() - 120000),
    });

    const claim = await validateAndClaimKycSession({ rawState: expiredState });
    assert.strictEqual(claim.valid, false);
    assert(claim.error!.includes("expired"));
  });

  // ---------------------------------------------------------------------------
  // SECTION 4: IDENTITY MATCHING ALGORITHMS
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 4: Identity Matching Algorithms ---");

  await test("Name matching: Exact match returns score 100", () => {
    const res = matchOwnerIdentity("Ramesh Chandra Sharma", "Ramesh Chandra Sharma");
    assert.strictEqual(res.match, true);
    assert.strictEqual(res.score, 100);
    assert.strictEqual(res.reviewRequired, false);
  });

  await test("Name matching: Strips honorifics/salutations (Mr., Shri)", () => {
    const res = matchOwnerIdentity("Mr. Ramesh Chandra Sharma", "Shri Ramesh Chandra Sharma");
    assert.strictEqual(res.match, true);
    assert.strictEqual(res.score, 100);
  });

  await test("Name matching: First and last name match with middle name omitted", () => {
    const res = matchOwnerIdentity("Ramesh Sharma", "Ramesh Chandra Sharma");
    assert.strictEqual(res.match, true);
    assert(res.score >= 90);
    assert.strictEqual(res.reviewRequired, false);
  });

  await test("Name matching: Substantial token variation triggers REVIEW_REQUIRED", () => {
    const res = matchOwnerIdentity("Ramesh Chandra Sharma", "Ramesh Verma");
    assert.strictEqual(res.reviewRequired, true);
  });

  await test("Name matching: Different person returns match: false (FAILED)", () => {
    const res = matchOwnerIdentity("Ramesh Sharma", "Suresh Verma");
    assert.strictEqual(res.match, false);
    assert.strictEqual(res.reviewRequired, false);
    assert(res.reason!.includes("Identity mismatch"));
  });

  // ---------------------------------------------------------------------------
  // SECTION 5: IDENTIFIER MASKING & DATA MINIMIZATION
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 5: Identifier Masking & Data Minimization ---");

  await test("Mask PAN correctly formats ABCDE1234F -> ABCDE****F", () => {
    const masked = maskPan("ABCDE1234F");
    assert.strictEqual(masked, "ABCDE****F");
  });

  await test("Mask Aadhaar correctly formats 123456789012 -> XXXX XXXX 9012", () => {
    const masked = maskAadhaar("123456789012");
    assert.strictEqual(masked, "XXXX XXXX 9012");
  });

  // ---------------------------------------------------------------------------
  // SECTION 6: END-TO-END VERIFICATION CALLBACK WORKFLOWS
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 6: End-to-End Verification Callback Workflows ---");

  await test("Successful PAN verification via callback", async () => {
    // 1. Initiate session
    const initReq = makeReq("/api/owner/kyc/initiate", owner1Token, "POST", { documentType: "pan" });
    const initRes = await initiateKyc(initReq);
    assert.strictEqual(initRes.status, 200);
    const initData = await initRes.json();
    assert(initData.redirectUrl !== undefined);

    // Parse state from redirectUrl
    const redirectUrl = new URL(initData.redirectUrl);
    const state = redirectUrl.searchParams.get("state")!;

    // 2. Simulate DigiLocker callback
    const callbackUrl = `/api/owner/kyc/callback?code=mock_auth_code_12345&state=${state}`;
    const cbReq = makeReq(callbackUrl, null, "GET", null, { accept: "application/json" });
    const cbRes = await kycCallbackGet(cbReq);
    assert.strictEqual(cbRes.status, 200);
    const cbData = await cbRes.json();
    assert.strictEqual(cbData.success, true);
    assert.strictEqual(cbData.status, "VERIFIED");
    assert.strictEqual(cbData.documentType, "pan");
    assert.strictEqual(cbData.maskedIdentifier, "ABCDE****F");

    // Verify stored in DB
    const stored = await mockDbState.owner_kyc_verifications.findOne({
      canonicalOwnerId: owner1Id,
      documentType: "pan",
    });
    assert.strictEqual(stored.status, "VERIFIED");
    assert.strictEqual(stored.maskedIdentifier, "ABCDE****F");
  });

  await test("Successful Aadhaar verification via callback", async () => {
    // 1. Initiate session
    const initReq = makeReq("/api/owner/kyc/initiate", owner1Token, "POST", { documentType: "aadhaar" });
    const initRes = await initiateKyc(initReq);
    const initData = await initRes.json();
    const redirectUrl = new URL(initData.redirectUrl);
    const state = redirectUrl.searchParams.get("state")!;

    // 2. Callback
    const callbackUrl = `/api/owner/kyc/callback?code=mock_auth_code_12345&state=${state}`;
    const cbReq = makeReq(callbackUrl, null, "GET", null, { accept: "application/json" });
    const cbRes = await kycCallbackGet(cbReq);
    assert.strictEqual(cbRes.status, 200);
    const cbData = await cbRes.json();
    assert.strictEqual(cbData.status, "VERIFIED");
    assert.strictEqual(cbData.maskedIdentifier, "XXXX XXXX 3210");
  });

  await test("Both PAN & Aadhaar verified -> Owner kycVerified flag synchronizes to true", async () => {
    // Both PAN and Aadhaar are now verified in mockDbState
    const ownerDoc = await mockDbState.propertyowners.findOne({ _id: owner1Id });
    assert.strictEqual(ownerDoc.kycVerified, true);
    assert.strictEqual(ownerDoc.verified, true);
    assert.strictEqual(ownerDoc.kycStatus, "verified");

    // Profile API should now return verified: true
    const { GET: getProfile } = require("@/app/api/owner/profile/route");
    const profReq = makeReq("/api/owner/profile", owner1Token);
    const profRes = await getProfile(profReq);
    const profData = await profRes.json();
    assert.strictEqual(profData.verified, true);
    assert.strictEqual(profData.kycStatus, "verified");
    assert.strictEqual(profData.completionBreakdown.kycReady, true);
  });

  await test("Callback handles owner denial / cancellation safely (CONSENT_DENIED)", async () => {
    const initReq = makeReq("/api/owner/kyc/initiate", owner1Token, "POST", { documentType: "pan" });
    const initRes = await initiateKyc(initReq);
    const initData = await initRes.json();
    const redirectUrl = new URL(initData.redirectUrl);
    const state = redirectUrl.searchParams.get("state")!;

    // Callback with error=access_denied
    const callbackUrl = `/api/owner/kyc/callback?error=access_denied&error_description=User+cancelled+DigiLocker+authorization&state=${state}`;
    const cbReq = makeReq(callbackUrl, null, "GET", null, { accept: "application/json" });
    const cbRes = await kycCallbackGet(cbReq);
    assert.strictEqual(cbRes.status, 400);
    const cbData = await cbRes.json();
    assert.strictEqual(cbData.status, "CONSENT_DENIED");
  });

  await test("Consent revocation marks document REVOKED and updates badge", async () => {
    const revokeReq = makeReq("/api/owner/kyc/consent/revoke", owner1Token, "POST", { documentType: "pan" });
    const revokeRes = await revokeConsent(revokeReq);
    assert.strictEqual(revokeRes.status, 200);

    // Verify status updated in DB
    const panDoc = await mockDbState.owner_kyc_verifications.findOne({
      canonicalOwnerId: owner1Id,
      documentType: "pan",
    });
    assert.strictEqual(panDoc.status, "REVOKED");

    // Owner overall badge should no longer be fully verified
    const ownerDoc = await mockDbState.propertyowners.findOne({ _id: owner1Id });
    assert.strictEqual(ownerDoc.kycVerified, false);
    assert.strictEqual(ownerDoc.verified, false);
  });

  // ---------------------------------------------------------------------------
  // SUMMARY
  // ---------------------------------------------------------------------------
  console.log("\n=======================================================");
  console.log(`   TEST EXECUTION COMPLETE: ${passed} PASSED, ${failed} FAILED   `);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runTestSuite().catch((err) => {
  console.error("Fatal test execution error:", err);
  process.exit(1);
});
