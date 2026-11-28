/**
 * Comprehensive Step 8 Test Suite: Bank Account Management, Mobile OTP & Verification
 */

import assert from "assert";
import crypto from "crypto";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
(process.env as Record<string, string | undefined>).JWT_SECRET = "test_jwt_secret_step8_key_12345";
(process.env as Record<string, string | undefined>).MONGODB_URI = "mock://test";
(process.env as Record<string, string | undefined>).MOCK_SMS = "true";
(process.env as Record<string, string | undefined>).MOCK_BANK_VERIFICATION = "true";
(process.env as Record<string, string | undefined>).OWNER_BANK_ENCRYPTION_KEY = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
(process.env as Record<string, string | undefined>).OWNER_BANK_OTP_HMAC_SECRET = "test_otp_hmac_secret_key_67890";

// Mock Database Infrastructure
class MockCollection {
  public docs: Map<string, any> = new Map();

  async findOne(query: any, options?: any) {
    let matched: any[] = [];
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) {
        matched.push(JSON.parse(JSON.stringify(doc)));
      }
    }
    if (options?.sort) {
      const sortKey = Object.keys(options.sort)[0];
      const sortDir = options.sort[sortKey];
      matched.sort((a, b) => {
        if (a[sortKey] < b[sortKey]) return sortDir === 1 ? -1 : 1;
        if (a[sortKey] > b[sortKey]) return sortDir === 1 ? 1 : -1;
        return 0;
      });
    }
    return matched.length > 0 ? matched[0] : null;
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
      sort: (s: any) => {
        const sortKey = Object.keys(s)[0];
        const sortDir = s[sortKey];
        matched.sort((a, b) => {
          if (a[sortKey] < b[sortKey]) return sortDir === 1 ? -1 : 1;
          if (a[sortKey] > b[sortKey]) return sortDir === 1 ? 1 : -1;
          return 0;
        });
        return cursor;
      },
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
    const cloned = { ...doc, _id };
    this.docs.set(String(_id), JSON.parse(JSON.stringify(cloned)));
    return { insertedId: _id, acknowledged: true };
  }

  async updateOne(query: any, update: any) {
    for (const [id, doc] of this.docs.entries()) {
      if (this.matchesQuery(doc, query)) {
        const updated = this.applyUpdate(doc, update);
        this.docs.set(id, updated);
        return { matchedCount: 1, modifiedCount: 1, acknowledged: true };
      }
    }
    return { matchedCount: 0, modifiedCount: 0, acknowledged: true };
  }

  async updateMany(query: any, update: any) {
    let count = 0;
    for (const [id, doc] of this.docs.entries()) {
      if (this.matchesQuery(doc, query)) {
        const updated = this.applyUpdate(doc, update);
        this.docs.set(id, updated);
        count++;
      }
    }
    return { matchedCount: count, modifiedCount: count, acknowledged: true };
  }

  async findOneAndUpdate(query: any, update: any, _options?: any) {
    for (const [id, doc] of this.docs.entries()) {
      if (this.matchesQuery(doc, query)) {
        const updated = this.applyUpdate(doc, update);
        this.docs.set(id, updated);
        return JSON.parse(JSON.stringify(updated));
      }
    }
    return null;
  }

  async countDocuments(query: any = {}) {
    let count = 0;
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) {
        count++;
      }
    }
    return count;
  }

  private matchesQuery(doc: any, query: any): boolean {
    if (!query || Object.keys(query).length === 0) return true;

    for (const [key, val] of Object.entries(query)) {
      if (key === "$or" && Array.isArray(val)) {
        const anyMatch = val.some((subQuery) => this.matchesQuery(doc, subQuery));
        if (!anyMatch) return false;
        continue;
      }

      if (val && typeof val === "object" && !(val instanceof ObjectId) && !(val instanceof Date)) {
        if ("$in" in val && Array.isArray((val as any).$in)) {
          const list = (val as any).$in.map(String);
          if (!list.includes(String(doc[key]))) return false;
          continue;
        }
        if ("$gte" in val) {
          const docTime = new Date(doc[key]).getTime();
          const targetTime = new Date((val as any).$gte).getTime();
          if (docTime < targetTime) return false;
          continue;
        }
      }

      if (doc[key] instanceof ObjectId || val instanceof ObjectId) {
        if (String(doc[key]) !== String(val)) return false;
        continue;
      }

      if (doc[key] !== val) return false;
    }
    return true;
  }

  private applyUpdate(doc: any, update: any): any {
    const updated = JSON.parse(JSON.stringify(doc));
    if (update.$set) {
      for (const [k, v] of Object.entries(update.$set)) {
        if (k.includes(".")) {
          const parts = k.split(".");
          let cur = updated;
          for (let i = 0; i < parts.length - 1; i++) {
            if (!cur[parts[i]]) cur[parts[i]] = {};
            cur = cur[parts[i]];
          }
          cur[parts[parts.length - 1]] = v;
        } else {
          updated[k] = v;
        }
      }
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        updated[k] = (updated[k] || 0) + (v as number);
      }
    }
    return updated;
  }
}

class MockDb {
  public collections: Map<string, MockCollection> = new Map();

  collection(name: string): any {
    if (!this.collections.has(name)) {
      this.collections.set(name, new MockCollection());
    }
    return this.collections.get(name);
  }
}

const mockDb = new MockDb();

import * as dbModule from "@/lib/db";
(dbModule as any).getDb = async () => mockDb;

// Imports under test
import { GET as getBankAccount } from "@/app/api/owner/bank-account/route";
import { POST as requestOtp } from "@/app/api/owner/bank-account/request-otp/route";
import { POST as verifyOtp } from "@/app/api/owner/bank-account/verify-otp/route";
import { POST as verifyOwnership } from "@/app/api/owner/bank-account/verify-ownership/route";
import { GET as getVerificationStatus } from "@/app/api/owner/bank-account/verification-status/route";
import {
  encryptAccountNumber,
  decryptAccountNumber,
} from "@/lib/services/bank/encryption";
import {
  generateSecureOtp,
  computeOtpHmac,
  verifyOtpHmac,
  computePayloadDigest,
} from "@/lib/services/bank/otp";
import { evaluateBankNameMatch } from "@/lib/services/bank/verification";

// Test Identities
const ownerId = new ObjectId("65f1a2b3c4d5e6f7a8b9c0d1");
const managerId = new ObjectId("65f1a2b3c4d5e6f7a8b9c0d2");

const ownerToken = jwt.sign(
  {
    userId: String(ownerId),
    email: "partner.owner@yatraexpertz.com",
    role: "owner",
  },
  process.env.JWT_SECRET!
);

const managerToken = jwt.sign(
  {
    userId: String(managerId),
    email: "desk.manager@yatraexpertz.com",
    role: "manager",
  },
  process.env.JWT_SECRET!
);

function makeReq(
  url: string,
  method = "GET",
  token?: string,
  body?: any
): NextRequest {
  const headers = new Headers();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (body) {
    headers.set("Content-Type", "application/json");
  }

  return new NextRequest(new URL(url, "http://localhost:3000"), {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
}

async function runStep8Tests() {
  console.log("\n=======================================================");
  console.log("   STEP 8 TEST SUITE: BANK ACCOUNT & OTP VERIFICATION  ");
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
      console.error(`         ${err.message}`);
      failed++;
    }
  }

  // Seed owner and manager in mock database
  const propOwnersCol = mockDb.collection("propertyowners");
  await propOwnersCol.insertOne({
    _id: ownerId,
    email: "partner.owner@yatraexpertz.com",
    ownerName: "Deepansh Tyagi",
    businessName: "Tyagi Grand Resort",
    businessType: "Hotel",
    phone: "9876543210",
    role: "owner",
    verified: true,
    active: true,
  });

  const usersCol = mockDb.collection("users");
  await usersCol.insertOne({
    _id: managerId,
    email: "desk.manager@yatraexpertz.com",
    name: "Front Desk Manager",
    phone: "9123456780",
    role: "manager",
    verified: true,
    active: true,
  });

  // ----------------------------------------------------
  // Section 1: Authentication & Manager Restrictions
  // ----------------------------------------------------
  console.log("--- Section 1: Authentication & Manager Permissions ---");

  await test("Reject unauthenticated request for bank account (401)", async () => {
    const req = makeReq("/api/owner/bank-account");
    const res = await getBankAccount(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Reject unauthenticated request for OTP (401)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", undefined, {});
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Manager permission restriction: Manager cannot view bank accounts (403)", async () => {
    const req = makeReq("/api/owner/bank-account", "GET", managerToken);
    const res = await getBankAccount(req);
    assert.strictEqual(res.status, 403);
    const json = await res.json();
    assert.ok(json.error.includes("Property managers cannot"));
  });

  await test("Manager permission restriction: Manager cannot request OTP (403)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", managerToken, {
      accountHolderName: "Manager Name",
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 403);
  });

  await test("Manager permission restriction: Manager cannot verify OTP or save bank details (403)", async () => {
    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", managerToken, {
      challengeId: "chn_123",
      otp: "123456",
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 403);
  });

  await test("Manager permission restriction: Manager cannot trigger bank ownership verification (403)", async () => {
    const req = makeReq("/api/owner/bank-account/verify-ownership", "POST", managerToken);
    const res = await verifyOwnership(req);
    assert.strictEqual(res.status, 403);
  });

  // ----------------------------------------------------
  // Section 2: Bank Input Validation & Normalization
  // ----------------------------------------------------
  console.log("\n--- Section 2: Bank Input Validation & Normalization ---");

  await test("Reject missing or short account holder name (<2 chars) (400)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
      accountHolderName: "A",
      bankName: "HDFC Bank",
      accountNumber: "50100123456789",
      confirmAccountNumber: "50100123456789",
      ifscCode: "HDFC0001234",
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("Account holder name"));
  });

  await test("Reject missing or short bank name (<2 chars) (400)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
      accountHolderName: "Deepansh Tyagi",
      bankName: "H",
      accountNumber: "50100123456789",
      confirmAccountNumber: "50100123456789",
      ifscCode: "HDFC0001234",
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("Bank name is required"));
  });

  await test("Reject non-numeric or short account number (<6 digits) (400)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
      accountHolderName: "Deepansh Tyagi",
      bankName: "HDFC Bank",
      accountNumber: "1234A",
      confirmAccountNumber: "1234A",
      ifscCode: "HDFC0001234",
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("Invalid account number"));
  });

  await test("Reject account number confirmation mismatch (400)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
      accountHolderName: "Deepansh Tyagi",
      bankName: "HDFC Bank",
      accountNumber: "50100123456789",
      confirmAccountNumber: "50100123456790",
      ifscCode: "HDFC0001234",
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("confirmation does not match"));
  });

  await test("Reject invalid IFSC code format (400)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
      accountHolderName: "Deepansh Tyagi",
      bankName: "HDFC Bank",
      accountNumber: "50100123456789",
      confirmAccountNumber: "50100123456789",
      ifscCode: "HDFC1234", // Missing 5th character '0' and proper length
    });
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("Invalid IFSC code"));
  });

  await test("Preserve leading zeros in account number (e.g. 000123456789)", async () => {
    const rawAccount = "000123456789";
    const enc = encryptAccountNumber(rawAccount, String(ownerId), 1);
    const dec = decryptAccountNumber(enc, String(ownerId), 1);
    assert.strictEqual(dec, rawAccount);
    assert.strictEqual(dec.startsWith("000"), true);
  });

  // ----------------------------------------------------
  // Section 3: AES-256-GCM Encryption & Decryption
  // ----------------------------------------------------
  console.log("\n--- Section 3: AES-256-GCM Authenticated Encryption ---");

  await test("Encrypt and decrypt account number successfully", () => {
    const raw = "50100123456789";
    const enc = encryptAccountNumber(raw, String(ownerId), 1);
    assert.ok(enc.ciphertext && enc.ciphertext !== raw);
    assert.strictEqual(enc.algorithm, "aes-256-gcm");
    assert.ok(enc.iv && enc.iv.length === 24); // 12-byte hex
    assert.ok(enc.authTag && enc.authTag.length === 32); // 16-byte hex

    const dec = decryptAccountNumber(enc, String(ownerId), 1);
    assert.strictEqual(dec, raw);
  });

  await test("Distinct random IV (nonce) generated for separate encryptions of same account", () => {
    const raw = "50100123456789";
    const enc1 = encryptAccountNumber(raw, String(ownerId), 1);
    const enc2 = encryptAccountNumber(raw, String(ownerId), 1);
    assert.notStrictEqual(enc1.iv, enc2.iv);
    assert.notStrictEqual(enc1.ciphertext, enc2.ciphertext);
  });

  await test("Tampered ciphertext rejection (GCM auth tag verification failure)", () => {
    const raw = "50100123456789";
    const enc = encryptAccountNumber(raw, String(ownerId), 1);
    const tampered = {
      ...enc,
      ciphertext: enc.ciphertext.slice(0, -2) + (enc.ciphertext.slice(-2) === "00" ? "11" : "00"),
    };
    assert.throws(() => {
      decryptAccountNumber(tampered, String(ownerId), 1);
    });
  });

  await test("Associated Authenticated Data (AAD) binding to ownerId & version (cross-owner swap rejection)", () => {
    const raw = "50100123456789";
    const enc = encryptAccountNumber(raw, String(ownerId), 1);
    const differentOwner = new ObjectId();
    assert.throws(() => {
      // Swapping ownerId must fail authentication tag check
      decryptAccountNumber(enc, String(differentOwner), 1);
    });
    assert.throws(() => {
      // Swapping version must fail authentication tag check
      decryptAccountNumber(enc, String(ownerId), 2);
    });
  });

  await test("Missing encryption key handling (fails closed)", () => {
    const originalKey = process.env.OWNER_BANK_ENCRYPTION_KEY;
    (process.env as Record<string, string | undefined>).OWNER_BANK_ENCRYPTION_KEY = "";
    try {
      assert.throws(() => {
        encryptAccountNumber("123456789", String(ownerId), 1);
      });
    } finally {
      (process.env as Record<string, string | undefined>).OWNER_BANK_ENCRYPTION_KEY = originalKey;
    }
  });

  // ----------------------------------------------------
  // Section 4: Cryptographic OTP Challenge Lifecycle
  // ----------------------------------------------------
  console.log("\n--- Section 4: Cryptographic OTP Challenge Lifecycle ---");

  await test("Cryptographic 6-digit OTP generation and keyed HMAC calculation", () => {
    const otp = generateSecureOtp();
    assert.strictEqual(otp.length, 6);
    assert.ok(/^\d{6}$/.test(otp));
    const hmac1 = computeOtpHmac(otp);
    const hmac2 = computeOtpHmac(otp);
    assert.strictEqual(hmac1, hmac2);
    assert.ok(hmac1.length === 64);
  });

  await test("Constant-time OTP comparison (rejects timing side-channel)", () => {
    const otp = "123456";
    const hmac = computeOtpHmac(otp);
    assert.strictEqual(verifyOtpHmac("123456", hmac), true);
    assert.strictEqual(verifyOtpHmac("123457", hmac), false);
    assert.strictEqual(verifyOtpHmac("000000", hmac), false);
    assert.strictEqual(verifyOtpHmac("", hmac), false);
  });

  await test("Fail-closed: Reject live OTP request when SMS unconfigured and not in mock mode (503)", async () => {
    const origMock = process.env.MOCK_SMS;
    const origEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).MOCK_SMS = "false";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    (process.env as Record<string, string | undefined>).SMS_PROVIDER = "";
    (process.env as Record<string, string | undefined>).SMS_API_KEY = "";

    try {
      const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, {
        accountHolderName: "Deepansh Tyagi",
        bankName: "HDFC Bank",
        accountNumber: "50100123456789",
        confirmAccountNumber: "50100123456789",
        ifscCode: "HDFC0001234",
      });
      const res = await requestOtp(req);
      assert.strictEqual(res.status, 503);
      const json = await res.json();
      assert.strictEqual(json.isConfigured, false);
      assert.ok(json.error.includes("SMS verification service is currently unavailable"));
    } finally {
      (process.env as Record<string, string | undefined>).MOCK_SMS = origMock;
      (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
    }
  });

  let validChallengeId = "";
  const validBankPayload = {
    accountHolderName: "Deepansh Tyagi",
    bankName: "HDFC Bank",
    accountNumber: "50100123456789",
    confirmAccountNumber: "50100123456789",
    ifscCode: "HDFC0001234",
  };

  await test("Request OTP successfully in authorized mock mode", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, validBankPayload);
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.ok(json.challengeId && json.challengeId.startsWith("chn_"));
    assert.strictEqual(json.resendAfterSeconds, 60);
    assert.strictEqual(json.expiresInSeconds, 300);
    assert.strictEqual(json.maskedPhone, "******3210");
    validChallengeId = json.challengeId;
  });

  await test("Enforce 60-second resend cooldown (429)", async () => {
    const req = makeReq("/api/owner/bank-account/request-otp", "POST", ownerToken, validBankPayload);
    const res = await requestOtp(req);
    assert.strictEqual(res.status, 429);
    const json = await res.json();
    assert.ok(json.error.includes("seconds before requesting another"));
  });

  await test("Payload digest binding: Rejects OTP if bank details were altered after challenge creation", async () => {
    // Manually fetch challenge OTP
    const challengesCol = mockDb.collection("owner_otp_challenges");
    const chn = await challengesCol.findOne({ challengeId: validChallengeId });
    assert.ok(chn);

    // Try verifying with a DIFFERENT bank account number
    const tamperedPayload = {
      ...validBankPayload,
      accountNumber: "50100999999999",
      confirmAccountNumber: "50100999999999",
      challengeId: validChallengeId,
      otp: "123456",
    };

    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, tamperedPayload);
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("Bank details have changed"));
  });

  await test("Reject invalid OTP and track remaining attempts (decrement to 0)", async () => {
    const attemptsChallengeId = `chn_att_${Date.now()}`;
    const challengesCol = mockDb.collection("owner_otp_challenges");
    await challengesCol.insertOne({
      challengeId: attemptsChallengeId,
      ownerId,
      purpose: "BANK_ACCOUNT_REGISTRATION",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), validBankPayload, "9876543210"),
      otpHmac: computeOtpHmac("999999"),
      attempts: 0,
      maxAttempts: 3,
      resendAvailableAt: new Date(),
      expiresAt: new Date(Date.now() + 300000),
      status: "PENDING",
      createdAt: new Date(),
    });

    const req1 = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: attemptsChallengeId,
      otp: "000000",
    });
    const res1 = await verifyOtp(req1);
    assert.strictEqual(res1.status, 400);
    const json1 = await res1.json();
    assert.strictEqual(json1.remainingAttempts, 2);

    const req2 = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: attemptsChallengeId,
      otp: "000000",
    });
    const res2 = await verifyOtp(req2);
    assert.strictEqual(res2.status, 400);
    const json2 = await res2.json();
    assert.strictEqual(json2.remainingAttempts, 1);
  });

  await test("Reject OTP when max attempts (3) exceeded (400)", async () => {
    const maxChnId = `chn_max_${Date.now()}`;
    const challengesCol = mockDb.collection("owner_otp_challenges");
    await challengesCol.insertOne({
      challengeId: maxChnId,
      ownerId,
      purpose: "BANK_ACCOUNT_REGISTRATION",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), validBankPayload, "9876543210"),
      otpHmac: computeOtpHmac("999999"),
      attempts: 3,
      maxAttempts: 3,
      resendAvailableAt: new Date(),
      expiresAt: new Date(Date.now() + 300000),
      status: "FAILED",
      createdAt: new Date(),
    });

    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: maxChnId,
      otp: "999999",
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(
      json.error.includes("Maximum verification attempts exceeded") ||
      json.error.includes("no longer valid")
    );
  });

  await test("Reject expired OTP challenge (400)", async () => {
    const challengesCol = mockDb.collection("owner_otp_challenges");
    const expChallengeId = `chn_exp_${Date.now()}`;
    await challengesCol.insertOne({
      challengeId: expChallengeId,
      ownerId,
      purpose: "BANK_ACCOUNT_REGISTRATION",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), validBankPayload, "9876543210"),
      otpHmac: computeOtpHmac("123456"),
      attempts: 0,
      maxAttempts: 3,
      resendAvailableAt: new Date(Date.now() - 60000),
      expiresAt: new Date(Date.now() - 10000), // Expired 10s ago
      status: "PENDING",
      createdAt: new Date(Date.now() - 400000),
    });

    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: expChallengeId,
      otp: "123456",
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("expired"));
  });

  // ----------------------------------------------------
  // Section 5: Bank Account Persistence & Masking
  // ----------------------------------------------------
  console.log("\n--- Section 5: Persistence, Masking & Sensitive Redaction ---");

  let secondChallengeId = "";
  let knownOtp = "789012";

  await test("Successful OTP verification atomically encrypts and persists bank account in active state", async () => {
    const challengesCol = mockDb.collection("owner_otp_challenges");
    secondChallengeId = `chn_valid_${Date.now()}`;
    await challengesCol.insertOne({
      challengeId: secondChallengeId,
      ownerId,
      purpose: "BANK_ACCOUNT_REGISTRATION",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), validBankPayload, "9876543210"),
      otpHmac: computeOtpHmac(knownOtp),
      attempts: 0,
      maxAttempts: 3,
      resendAvailableAt: new Date(),
      expiresAt: new Date(Date.now() + 300000),
      status: "PENDING",
      createdAt: new Date(),
    });

    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: secondChallengeId,
      otp: knownOtp,
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.bankAccount.accountHolderName, "Deepansh Tyagi");
    assert.strictEqual(json.bankAccount.bankName, "HDFC Bank");
    assert.strictEqual(json.bankAccount.maskedAccountNumber, "XXXXXXXXXX6789");
    assert.strictEqual(json.bankAccount.accountNumberLast4, "6789");
    assert.strictEqual(json.bankAccount.accountVersion, 1);
    assert.strictEqual(json.bankAccount.accountStatus, "ACTIVE");
  });

  await test("Single-use atomic consumption: Replay attack rejection (cannot reuse consumed OTP)", async () => {
    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...validBankPayload,
      challengeId: secondChallengeId,
      otp: knownOtp,
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.ok(json.error.includes("already been used") || json.error.includes("no longer valid"));
  });

  await test("Account masking: GET /api/owner/bank-account returns masked numbers and zero plaintext accounts", async () => {
    const req = makeReq("/api/owner/bank-account", "GET", ownerToken);
    const res = await getBankAccount(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.hasSavedAccount, true);
    assert.strictEqual(json.bankAccount.maskedAccountNumber, "XXXXXXXXXX6789");
    assert.strictEqual(json.bankAccount.accountNumberLast4, "6789");
    assert.strictEqual(json.bankAccount.accountNumber, undefined);
    assert.strictEqual(json.bankAccount.encryptedAccountNumber, undefined);
  });

  await test("Sensitive API response redaction: Response contains zero keys, ciphertexts, or OTP hashes", async () => {
    const req = makeReq("/api/owner/bank-account", "GET", ownerToken);
    const res = await getBankAccount(req);
    const text = await res.text();
    assert.strictEqual(text.includes("otpHmac"), false);
    assert.strictEqual(text.includes("ciphertext"), false);
    assert.strictEqual(text.includes("authTag"), false);
    assert.strictEqual(text.includes("keyVersion"), false);
  });

  await test("Bank account replacement: Creating new bank account supersedes old account (version increments)", async () => {
    const replacementPayload = {
      accountHolderName: "Deepansh Tyagi",
      bankName: "ICICI Bank",
      accountNumber: "00112233445566",
      confirmAccountNumber: "00112233445566",
      ifscCode: "ICIC0001234",
    };

    const replaceChallengeId = `chn_rep_${Date.now()}`;
    const replaceOtp = "654321";
    const challengesCol = mockDb.collection("owner_otp_challenges");
    await challengesCol.insertOne({
      challengeId: replaceChallengeId,
      ownerId,
      purpose: "BANK_ACCOUNT_CHANGE",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), replacementPayload, "9876543210"),
      otpHmac: computeOtpHmac(replaceOtp),
      attempts: 0,
      maxAttempts: 3,
      resendAvailableAt: new Date(),
      expiresAt: new Date(Date.now() + 300000),
      status: "PENDING",
      createdAt: new Date(),
    });

    const req = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...replacementPayload,
      challengeId: replaceChallengeId,
      otp: replaceOtp,
    });
    const res = await verifyOtp(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.bankAccount.accountVersion, 2);
    assert.strictEqual(json.bankAccount.bankName, "ICICI Bank");
    assert.strictEqual(json.bankAccount.accountNumberLast4, "5566");

    // Verify old account was marked REPLACED
    const bankCol = mockDb.collection("owner_bank_accounts");
    const v1Account = await bankCol.findOne({ ownerId, accountVersion: 1 });
    assert.strictEqual(v1Account.accountStatus, "REPLACED");
    const v2Account = await bankCol.findOne({ ownerId, accountVersion: 2 });
    assert.strictEqual(v2Account.accountStatus, "ACTIVE");
  });

  await test("Owner phone verification status synchronized upon successful mobile authorization", async () => {
    const ownerDoc = await propOwnersCol.findOne({ _id: ownerId });
    assert.strictEqual(ownerDoc.phoneVerified, true);
    assert.strictEqual(ownerDoc.mobileVerified, true);
  });

  // ----------------------------------------------------
  // Section 6: Cashfree Ownership Verification & Name Matching
  // ----------------------------------------------------
  console.log("\n--- Section 6: Bank Ownership Verification & Name Matching ---");

  await test("Provider readiness: Fail closed when Cashfree credentials missing and not in mock mode (503)", async () => {
    const origMock = process.env.MOCK_BANK_VERIFICATION;
    const origEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).MOCK_BANK_VERIFICATION = "false";
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";
    (process.env as Record<string, string | undefined>).CASHFREE_VERIFICATION_CLIENT_ID = "";
    (process.env as Record<string, string | undefined>).CASHFREE_VERIFICATION_CLIENT_SECRET = "";

    try {
      const req = makeReq("/api/owner/bank-account/verify-ownership", "POST", ownerToken);
      const res = await verifyOwnership(req);
      assert.strictEqual(res.status, 503);
      const json = await res.json();
      assert.strictEqual(json.isConfigured, false);
      assert.ok(json.error.includes("Cashfree Bank Verification service is currently unavailable"));
    } finally {
      (process.env as Record<string, string | undefined>).MOCK_BANK_VERIFICATION = origMock;
      (process.env as Record<string, string | undefined>).NODE_ENV = origEnv;
    }
  });

  await test("Direct personal name match evaluated as VERIFIED (score >= 0.7)", () => {
    const evalResult = evaluateBankNameMatch("Deepansh Tyagi", "Deepansh Tyagi", "Tyagi Resort");
    assert.strictEqual(evalResult.status, "VERIFIED");
    assert.strictEqual(evalResult.matchType, "DIRECT_MATCH");
    assert.ok(evalResult.score >= 0.7);
  });

  await test("Corporate/business account name match evaluated as VERIFIED (matches business name)", () => {
    const evalResult = evaluateBankNameMatch("Tyagi Grand Resort Private Limited", "Deepansh Tyagi", "Tyagi Grand Resort");
    assert.strictEqual(evalResult.status, "VERIFIED");
    assert.strictEqual(evalResult.matchType, "BUSINESS_MATCH");
  });

  await test("Partial name overlap evaluated as REVIEW_REQUIRED (requires administrative review)", () => {
    const evalResult = evaluateBankNameMatch("Deepak Tyagi", "Deepansh Tyagi", "Luxury Stays");
    assert.strictEqual(evalResult.status, "REVIEW_REQUIRED");
    assert.ok(evalResult.remarks.includes("Manual review required") || evalResult.remarks.includes("review"));
  });

  await test("Complete name mismatch evaluated as REVIEW_REQUIRED with explicit warning", () => {
    const evalResult = evaluateBankNameMatch("Ramesh Sharma", "Deepansh Tyagi", "Tyagi Resort");
    assert.strictEqual(evalResult.status, "REVIEW_REQUIRED");
    assert.strictEqual(evalResult.matchType, "MISMATCH");
    assert.ok(evalResult.remarks.includes("Administrative verification required"));
  });

  await test("Execute ownership verification for active account in mock mode (VERIFIED)", async () => {
    const req = makeReq("/api/owner/bank-account/verify-ownership", "POST", ownerToken);
    const res = await verifyOwnership(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.status, "VERIFIED");

    // Check GET status
    const statReq = makeReq("/api/owner/bank-account/verification-status", "GET", ownerToken);
    const statRes = await getVerificationStatus(statReq);
    assert.strictEqual(statRes.status, 200);
    const statJson = await statRes.json();
    assert.strictEqual(statJson.verificationStatus, "VERIFIED");
    assert.strictEqual(statJson.isProviderConfigured, true);
  });

  await test("Invalid bank account (does not exist at bank) evaluated as FAILED", async () => {
    // Add an account ending with 0000 which triggers mock invalid account
    const invalidPayload = {
      accountHolderName: "Deepansh Tyagi",
      bankName: "SBI",
      accountNumber: "1234560000",
      confirmAccountNumber: "1234560000",
      ifscCode: "SBIN0001234",
    };

    const chnId = `chn_inv_${Date.now()}`;
    const otp = "112233";
    const challengesCol = mockDb.collection("owner_otp_challenges");
    await challengesCol.insertOne({
      challengeId: chnId,
      ownerId,
      purpose: "BANK_ACCOUNT_CHANGE",
      phone: "9876543210",
      payloadDigest: computePayloadDigest(String(ownerId), invalidPayload, "9876543210"),
      otpHmac: computeOtpHmac(otp),
      attempts: 0,
      maxAttempts: 3,
      resendAvailableAt: new Date(),
      expiresAt: new Date(Date.now() + 300000),
      status: "PENDING",
      createdAt: new Date(),
    });

    const verifyReq = makeReq("/api/owner/bank-account/verify-otp", "POST", ownerToken, {
      ...invalidPayload,
      challengeId: chnId,
      otp,
    });
    await verifyOtp(verifyReq);

    // Now verify ownership on the account ending in 0000
    const req = makeReq("/api/owner/bank-account/verify-ownership", "POST", ownerToken);
    const res = await verifyOwnership(req);
    assert.strictEqual(res.status, 400);
    const json = await res.json();
    assert.strictEqual(json.success, false);
    assert.strictEqual(json.status, "FAILED");
  });

  console.log("\n=======================================================");
  console.log(`  STEP 8 SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL: ${passed + failed})`);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runStep8Tests().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
