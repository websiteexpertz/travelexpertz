/**
 * Comprehensive Step 5 Test Suite: Revenue, Earnings & Settlement Management
 * Validates authentication, cross-tenant security, shared financial calculator,
 * payment allocation matrices, settlement ledgers, and statement CSV exports.
 */

import assert from "assert";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
process.env.JWT_SECRET = "test_jwt_secret_step5_key_789";
process.env.MONGODB_URI = "mock://test";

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

  find(query: any = {}, options: any = {}) {
    let matched: any[] = [];
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) {
        matched.push(JSON.parse(JSON.stringify(doc)));
      }
    }

    let skipN = 0;
    let limitN = Number.MAX_SAFE_INTEGER;
    let sortObj: any = null;

    const cursor: any = {
      project: () => cursor,
      sort: (s: any) => {
        sortObj = s;
        return cursor;
      },
      skip: (n: number) => {
        skipN = n;
        return cursor;
      },
      limit: (n: number) => {
        limitN = n;
        return cursor;
      },
      toArray: async () => {
        let res = [...matched];
        if (sortObj) {
          const sortKey = Object.keys(sortObj)[0];
          if (sortKey) {
            const dir = sortObj[sortKey];
            res.sort((a, b) => {
              const valA = a[sortKey] || 0;
              const valB = b[sortKey] || 0;
              return dir === 1 ? (valA > valB ? 1 : -1) : valA < valB ? 1 : -1;
            });
          }
        }
        return res.slice(skipN, skipN + limitN);
      },
    };

    return cursor;
  }

  async countDocuments(query: any = {}) {
    let count = 0;
    for (const doc of this.docs.values()) {
      if (this.matchesQuery(doc, query)) count++;
    }
    return count;
  }

  async insertOne(doc: any) {
    const id = doc._id || new ObjectId();
    const saved = { ...doc, _id: id };
    this.docs.set(id.toString(), saved);
    return { insertedId: id };
  }

  async updateOne(filter: any, update: any) {
    const doc = await this.findOne(filter);
    if (!doc) return { matchedCount: 0, modifiedCount: 0 };

    let updated = { ...doc };
    if (update.$set) {
      updated = { ...updated, ...update.$set };
    }
    if (update.$inc) {
      for (const [k, v] of Object.entries(update.$inc)) {
        updated[k] = (Number(updated[k]) || 0) + Number(v);
      }
    }
    this.docs.set(doc._id.toString(), updated);
    return { matchedCount: 1, modifiedCount: 1 };
  }

  private matchesQuery(doc: any, query: any): boolean {
    for (const [key, val] of Object.entries(query)) {
      if (key === "$or" && Array.isArray(val)) {
        const anyMatch = val.some((subQuery) => this.matchesQuery(doc, subQuery));
        if (!anyMatch) return false;
        continue;
      }
      if (key === "$and" && Array.isArray(val)) {
        const allMatch = val.every((subQuery) => this.matchesQuery(doc, subQuery));
        if (!allMatch) return false;
        continue;
      }

      const docVal = this.getNestedValue(doc, key);

      if (val && typeof val === "object" && !Array.isArray(val) && !(val instanceof ObjectId) && !(val instanceof Date)) {
        if ("$in" in val) {
          const inList = (val as any).$in;
          if (Array.isArray(docVal)) {
            const hasCommon = docVal.some((item) =>
              inList.some((t: any) => String(t) === String(item))
            );
            if (!hasCommon) return false;
          } else {
            const matched = inList.some((t: any) => String(t) === String(docVal));
            if (!matched) return false;
          }
          continue;
        }
        if ("$nin" in val) {
          const ninList = (val as any).$nin;
          const matched = ninList.some((t: any) => String(t) === String(docVal));
          if (matched) return false;
          continue;
        }
        if ("$gte" in val || "$lte" in val || "$gt" in val || "$lt" in val) {
          const dVal = docVal instanceof Date ? docVal.getTime() : new Date(docVal).getTime();
          if ("$gte" in val && dVal < new Date((val as any).$gte).getTime()) return false;
          if ("$lte" in val && dVal > new Date((val as any).$lte).getTime()) return false;
          if ("$gt" in val && dVal <= new Date((val as any).$gt).getTime()) return false;
          if ("$lt" in val && dVal >= new Date((val as any).$lt).getTime()) return false;
          continue;
        }
        if ("$ne" in val) {
          if (String(docVal) === String((val as any).$ne)) return false;
          continue;
        }
        if ("$regex" in val) {
          const re = new RegExp((val as any).$regex, (val as any).$options || "");
          if (!re.test(String(docVal || ""))) return false;
          continue;
        }
      }

      if (val instanceof RegExp) {
        if (!val.test(String(docVal || ""))) return false;
        continue;
      }

      if (val instanceof ObjectId || docVal instanceof ObjectId) {
        if (String(docVal) !== String(val)) return false;
        continue;
      }

      if (val instanceof Date || docVal instanceof Date) {
        const d1 = docVal instanceof Date ? docVal.toISOString() : String(docVal);
        const d2 = val instanceof Date ? val.toISOString() : String(val);
        if (d1 !== d2) return false;
        continue;
      }

      if (String(docVal) !== String(val)) {
        return false;
      }
    }
    return true;
  }

  private getNestedValue(obj: any, path: string): any {
    if (!obj) return undefined;
    const parts = path.split(".");
    let curr = obj;
    for (const part of parts) {
      if (curr === undefined || curr === null) return undefined;
      curr = curr[part];
    }
    return curr;
  }
}

class MockDb {
  public collections: Map<string, MockCollection> = new Map();

  collection(name: string): MockCollection {
    if (!this.collections.has(name)) {
      this.collections.set(name, new MockCollection());
    }
    return this.collections.get(name)!;
  }
}

// Module Mocks
const mockDb = new MockDb();
const dbModule = require("@/lib/db");
dbModule.getDb = async () => mockDb;

// Import Target APIs & Services
const { calculateBookingFinancials } = require("@/lib/services/financial-calculator");
const { GET: getRevenueOverview } = require("@/app/api/owner/revenue/route");
const { GET: getRevenueTransactions } = require("@/app/api/owner/revenue/transactions/route");
const { GET: getRevenueExport } = require("@/app/api/owner/revenue/export/route");
const { GET: getSettlements } = require("@/app/api/owner/settlements/route");
const { GET: getSettlementDetail } = require("@/app/api/owner/settlements/[id]/route");

// Test Suite Orchestration
async function runStep5Tests() {
  console.log("\n=======================================================");
  console.log("   STEP 5: REVENUE, EARNINGS & SETTLEMENT TEST SUITE   ");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`  [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`  [FAIL] ${name}`);
      console.error(`         Error: ${err.message}`);
      if (err.stack) {
        console.error(`         ${err.stack.split("\n").slice(1, 4).join("\n         ")}`);
      }
      failed++;
    }
  }

  // Setup Test Data
  const ownerA_Id = new ObjectId("650000000000000000000001");
  const ownerB_Id = new ObjectId("650000000000000000000002");
  const userA_Id = new ObjectId("650000000000000000000011");
  const userB_Id = new ObjectId("650000000000000000000012");

  const propertyA1_Id = new ObjectId("650000000000000000000101");
  const propertyA2_Id = new ObjectId("650000000000000000000102");
  const propertyB1_Id = new ObjectId("650000000000000000000201");

  // Populate Owners
  const ownerColl = mockDb.collection("propertyowners");
  const userColl = mockDb.collection("users");
  const hotelColl = mockDb.collection("hotels");
  const homestayColl = mockDb.collection("homestays");
  const bookingColl = mockDb.collection("bookings");
  const settlementColl = mockDb.collection("owner_settlements");

  await ownerColl.insertOne({
    _id: ownerA_Id,
    email: "owner.a@example.com",
    role: "owner",
    ownerName: "Host Alpha",
    businessName: "Alpha Resorts Pvt Ltd",
    verificationStatus: "VERIFIED",
    properties: [propertyA1_Id, propertyA2_Id],
  });

  await userColl.insertOne({
    _id: userA_Id,
    email: "owner.a@example.com",
    role: "owner",
    name: "Host Alpha",
  });

  await ownerColl.insertOne({
    _id: ownerB_Id,
    email: "owner.b@example.com",
    role: "owner",
    ownerName: "Host Beta",
    businessName: "Beta Retreats",
    verificationStatus: "VERIFIED",
    properties: [propertyB1_Id],
  });

  await userColl.insertOne({
    _id: userB_Id,
    email: "owner.b@example.com",
    role: "owner",
    name: "Host Beta",
  });

  // Populate Properties
  await hotelColl.insertOne({
    _id: propertyA1_Id,
    name: "Alpha Grand Hotel",
    propertyType: "hotel",
    ownerId: ownerA_Id,
    commissionRate: 10,
    address: { city: "Manali", state: "Himachal Pradesh" },
  });

  await homestayColl.insertOne({
    _id: propertyA2_Id,
    name: "Alpha Alpine Homestay",
    propertyType: "homestay",
    ownerId: ownerA_Id,
    commissionRate: 12,
    address: { city: "Shimla", state: "Himachal Pradesh" },
  });

  await hotelColl.insertOne({
    _id: propertyB1_Id,
    name: "Beta Palace Hotel",
    propertyType: "hotel",
    ownerId: ownerB_Id,
    commissionRate: 15,
    address: { city: "Jaipur", state: "Rajasthan" },
  });

  // Auth Tokens
  const tokenOwnerA = jwt.sign(
    { userId: userA_Id.toString(), id: userA_Id.toString(), email: "owner.a@example.com", role: "owner" },
    process.env.JWT_SECRET!
  );

  const tokenOwnerB = jwt.sign(
    { userId: userB_Id.toString(), id: userB_Id.toString(), email: "owner.b@example.com", role: "owner" },
    process.env.JWT_SECRET!
  );

  const tokenInvalidRole = jwt.sign(
    { userId: new ObjectId().toString(), id: new ObjectId().toString(), email: "guest@example.com", role: "user" },
    process.env.JWT_SECRET!
  );

  // Helper to create mock NextRequest
  const createReq = (url: string, token?: string): NextRequest => {
    const headers: Record<string, string> = {
      host: "localhost:3000",
    };
    if (token) {
      headers["authorization"] = `Bearer ${token}`;
    }
    return new NextRequest(new URL(url, "http://localhost:3000"), { headers });
  };

  // -------------------------------------------------------------------------
  // SECTION 1: AUTHENTICATION & CROSS-TENANT SECURITY
  // -------------------------------------------------------------------------
  console.log("--- Section 1: Authentication & Cross-Tenant Security ---");

  await test("Test 1: Reject unauthenticated request to /api/owner/revenue (401)", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue");
    const res = await getRevenueOverview(req);
    assert.strictEqual(res.status, 401, "Expected status 401 Unauthorized");
  });

  await test("Test 2: Reject invalid/tampered token (401)", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue", "invalid.jwt.token");
    const res = await getRevenueOverview(req);
    assert.strictEqual(res.status, 401, "Expected status 401 Unauthorized");
  });

  await test("Test 3: Reject non-owner role in JWT (401/403/404)", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue", tokenInvalidRole);
    const res = await getRevenueOverview(req);
    assert([401, 403, 404].includes(res.status), `Expected rejection status 401/403/404, got ${res.status}`);
  });

  // Populate sample bookings for Owner A and Owner B
  const bookingA1_Id = new ObjectId("650000000000000000001001");
  const bookingA2_Id = new ObjectId("650000000000000000001002");
  const bookingB1_Id = new ObjectId("650000000000000000002001");

  await bookingColl.insertOne({
    _id: bookingA1_Id,
    bookingReference: "YATRA-REV-A1",
    propertyId: propertyA1_Id,
    propertyType: "hotel",
    propertyName: "Alpha Grand Hotel",
    customerName: "Rahul Sharma",
    createdAt: new Date(),
    bookingStatus: "confirmed",
    paymentStatus: "paid",
    paymentOption: "full",
    pricing: {
      totalPrice: 10000,
      basePrice: 8500,
      taxAmount: 1500,
    },
    totalAmount: 10000,
    paidAmount: 10000,
    cashfreePayments: [
      {
        paymentId: "cf_pay_a1",
        amount: 10000,
        status: "SUCCESS",
        paymentMethod: "upi",
        paidAt: new Date().toISOString(),
      },
    ],
  });

  await bookingColl.insertOne({
    _id: bookingA2_Id,
    bookingReference: "YATRA-REV-A2",
    propertyId: propertyA2_Id,
    propertyType: "homestay",
    propertyName: "Alpha Alpine Homestay",
    customerName: "Anita Verma",
    createdAt: new Date(),
    bookingStatus: "confirmed",
    paymentStatus: "paid",
    paymentOption: "commission", // 15% platform fee online, rest at property
    pricing: {
      totalPrice: 5000,
      platformFee: 750,
      balanceDueAtHotel: 4250,
    },
    totalAmount: 5000,
    paidAmount: 750,
    cashfreePayments: [
      {
        paymentId: "cf_pay_a2",
        amount: 750,
        status: "SUCCESS",
        paidAt: new Date().toISOString(),
      },
    ],
    propertyPayments: [
      {
        id: "prop_pay_a2",
        amount: 4250,
        paymentMethod: "CASH",
        collectedAt: new Date().toISOString(),
        recordedBy: "Host Alpha",
      },
    ],
  });

  await bookingColl.insertOne({
    _id: bookingB1_Id,
    bookingReference: "YATRA-REV-B1",
    propertyId: propertyB1_Id,
    propertyType: "hotel",
    propertyName: "Beta Palace Hotel",
    customerName: "Sanjay Patel",
    createdAt: new Date(),
    bookingStatus: "confirmed",
    paymentStatus: "paid",
    paymentOption: "full",
    pricing: {
      totalPrice: 20000,
    },
    totalAmount: 20000,
    paidAmount: 20000,
    cashfreePayments: [
      {
        paymentId: "cf_pay_b1",
        amount: 20000,
        status: "SUCCESS",
        paidAt: new Date().toISOString(),
      },
    ],
  });

  await test("Test 4: Cross-tenant isolation in /api/owner/revenue (Owner A sees only their revenue)", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue?range=last30d", tokenOwnerA);
    const res = await getRevenueOverview(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    // Owner A's bookings: 10,000 + 5,000 = 15,000. Owner B's 20,000 must NOT be present!
    assert.strictEqual(json.kpis.grossBookingValue, 15000, "Owner A GBV must equal 15,000");
    assert.strictEqual(json.properties.length, 2, "Owner A must see exactly 2 properties");
    const propertyNames = json.properties.map((p: any) => p.name);
    assert(propertyNames.includes("Alpha Grand Hotel"));
    assert(propertyNames.includes("Alpha Alpine Homestay"));
    assert(!propertyNames.includes("Beta Palace Hotel"), "Owner A must not see Owner B's property");
  });

  // Populate sample settlement for Owner B
  const settlementB_Id = new ObjectId("650000000000000000003002");
  await settlementColl.insertOne({
    _id: settlementB_Id,
    settlementReference: "SETTLE-B-001",
    ownerId: ownerB_Id,
    propertyIds: [propertyB1_Id],
    status: "SETTLED",
    eligibleGrossAmount: 20000,
    platformCommissionDeductions: 3000,
    otherDeductions: 0,
    netSettlementAmount: 17000,
    bookingCount: 1,
    bookingAllocations: [
      {
        bookingId: bookingB1_Id,
        bookingReference: "YATRA-REV-B1",
        propertyName: "Beta Palace Hotel",
        grossBookingAmount: 20000,
        onlineCollectedAmount: 20000,
        directPropertyCollectedAmount: 0,
        platformCommission: 3000,
        netOwnerAllocation: 17000,
      },
    ],
    utrReference: "HDFC987654321012",
    settlementDate: new Date(),
    bankAccountSummary: {
      bankName: "HDFC Bank",
      maskedAccountNumber: "••••••••4321",
      ifsc: "HDFC0001234",
    },
    createdAt: new Date(),
  });

  await test("Test 5: Cross-tenant isolation in /api/owner/settlements/[id] (Owner A accessing Owner B returns 403)", async () => {
    const req = createReq(`http://localhost:3000/api/owner/settlements/${settlementB_Id.toString()}`, tokenOwnerA);
    const res = await getSettlementDetail(req, { params: { id: settlementB_Id.toString() } });
    assert.strictEqual(res.status, 403, "Expected status 403 Forbidden for cross-tenant settlement access");
  });

  // -------------------------------------------------------------------------
  // SECTION 2: SHARED FINANCIAL CALCULATOR & PAYMENT MATRICES
  // -------------------------------------------------------------------------
  console.log("\n--- Section 2: Financial Calculator & Payment Allocation Matrices ---");

  await test("Test 6: Full Online Booking (100% paid online via Cashfree)", async () => {
    const b = {
      paymentOption: "full",
      totalAmount: 10000,
      pricing: { totalPrice: 10000, basePrice: 9000, taxAmount: 1000 },
      cashfreePayments: [{ amount: 10000, status: "SUCCESS" }],
    };

    const fin = calculateBookingFinancials(b, 10); // 10% commission = 1,000
    assert.strictEqual(fin.grossBookingValue, 10000);
    assert.strictEqual(fin.netTotalReceived, 10000);
    assert.strictEqual(fin.outstandingBalance, 0);
    assert.strictEqual(fin.overpayment, 0);
    assert.strictEqual(fin.platformCommission, 1000);
    assert.strictEqual(fin.netOwnerEarnings, 9000);
    assert.strictEqual(fin.onlineReceived, 10000);
    assert.strictEqual(fin.propertyReceived, 0);
    // Platform holds: onlineReceived (10,000) - platformCommission (1,000) = 9,000
    assert.strictEqual(fin.platformHeldFunds, 9000);
  });

  await test("Test 7: Advance Payment Booking (Commission paid online, balance at hotel)", async () => {
    const b = {
      paymentOption: "commission",
      totalAmount: 6000,
      pricing: { totalPrice: 6000, platformFee: 900, balanceDueAtHotel: 5100 },
      cashfreePayments: [{ amount: 900, status: "SUCCESS" }],
      propertyPayments: [{ amount: 5100, paymentMethod: "CASH" }],
    };

    const fin = calculateBookingFinancials(b, 15);
    assert.strictEqual(fin.grossBookingValue, 6000);
    assert.strictEqual(fin.onlineReceived, 900);
    assert.strictEqual(fin.propertyReceived, 5100);
    assert.strictEqual(fin.netTotalReceived, 6000);
    assert.strictEqual(fin.outstandingBalance, 0);
    assert.strictEqual(fin.platformCommission, 900);
    assert.strictEqual(fin.netOwnerEarnings, 5100);
    // Host collected 5,100 directly at hotel, Yatra received 900 commission. Platform holds ₹0 for host!
    assert.strictEqual(fin.platformHeldFunds, 0, "Platform held funds must be 0 for advance payment bookings");
    assert.strictEqual(fin.pendingCommissionPayableToPlatform, 0);
  });

  await test("Test 8: Pay at Hotel Booking (100% collected by host at desk)", async () => {
    const b = {
      paymentOption: "pay_at_hotel",
      totalAmount: 4000,
      pricing: { totalPrice: 4000 },
      cashfreePayments: [],
      propertyPayments: [{ amount: 4000, paymentMethod: "UPI" }],
    };

    const fin = calculateBookingFinancials(b, 10); // 10% commission = 400
    assert.strictEqual(fin.grossBookingValue, 4000);
    assert.strictEqual(fin.onlineReceived, 0);
    assert.strictEqual(fin.propertyReceived, 4000);
    assert.strictEqual(fin.netTotalReceived, 4000);
    assert.strictEqual(fin.platformCommission, 400);
    assert.strictEqual(fin.netOwnerEarnings, 3600);
    // Platform collected 0, host collected 4,000. Host owes platform 400 commission.
    assert.strictEqual(fin.platformHeldFunds, 0);
    assert.strictEqual(fin.pendingCommissionPayableToPlatform, 400, "Host owes 400 platform fee");
  });

  await test("Test 9: Refund Deduction without double-counting", async () => {
    const b = {
      paymentOption: "full",
      totalAmount: 8000,
      cashfreePayments: [{ amount: 8000, status: "SUCCESS" }],
      refunds: [{ amount: 2000, status: "SUCCESS" }],
    };

    const fin = calculateBookingFinancials(b, 10);
    assert.strictEqual(fin.grossTotalReceived, 8000);
    assert.strictEqual(fin.refundAmount, 2000);
    assert.strictEqual(fin.netTotalReceived, 6000, "Net total received must be gross minus refund");
    assert.strictEqual(fin.hasDiscrepancy, false);
  });

  await test("Test 10: Overpayment Detection (Zero clamping eliminated)", async () => {
    const b = {
      paymentOption: "full",
      totalAmount: 5000,
      cashfreePayments: [{ amount: 6000, status: "SUCCESS" }],
    };

    const fin = calculateBookingFinancials(b, 10);
    assert.strictEqual(fin.outstandingBalance, 0);
    assert.strictEqual(fin.overpayment, 1000, "Overpayment of 1,000 must be captured accurately");
  });

  await test("Test 11: Discrepancy Detection (Refund exceeding recorded receipts)", async () => {
    const b = {
      paymentOption: "full",
      totalAmount: 5000,
      cashfreePayments: [{ amount: 2000, status: "SUCCESS" }],
      refunds: [{ amount: 3000, status: "SUCCESS" }], // 3,000 > 2,000
    };

    const fin = calculateBookingFinancials(b, 10);
    assert.strictEqual(fin.hasDiscrepancy, true, "Discrepancy flag must be true when refund exceeds receipt");
  });

  // -------------------------------------------------------------------------
  // SECTION 3: REVENUE OVERVIEW API (/api/owner/revenue)
  // -------------------------------------------------------------------------
  console.log("\n--- Section 3: Revenue Overview API ---");

  await test("Test 12: Aggregate KPIs accurately in /api/owner/revenue", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue?range=thisMonth", tokenOwnerA);
    const res = await getRevenueOverview(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    assert.strictEqual(json.kpis.grossBookingValue, 15000);
    assert.strictEqual(json.kpis.bookingCounts.total, 2);
    assert.strictEqual(json.kpis.bookingCounts.fullyPaid, 2);
    // Booking A1 (10,000 full online @ 10% = 1,000 comm)
    // Booking A2 (5,000 advance @ 12% = 600 comm, or platformFee 750)
    assert(json.kpis.netOwnerEarnings > 0);
    assert(json.kpis.paymentsCollected.gross > 0);
  });

  await test("Test 13: Property filter parameter (propertyId) isolates property metrics", async () => {
    const req = createReq(
      `http://localhost:3000/api/owner/revenue?range=last30d&propertyId=${propertyA1_Id.toString()}`,
      tokenOwnerA
    );
    const res = await getRevenueOverview(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    // Only Property A1 has 10,000
    assert.strictEqual(json.kpis.grossBookingValue, 10000);
    assert.strictEqual(json.kpis.bookingCounts.total, 1);
  });

  await test("Test 14: Date range filter partitions records correctly", async () => {
    // Insert an old booking from 90 days ago
    const oldDate = new Date();
    oldDate.setDate(oldDate.getDate() - 90);

    await bookingColl.insertOne({
      _id: new ObjectId("650000000000000000001099"),
      bookingReference: "YATRA-OLD-A",
      propertyId: propertyA1_Id,
      propertyName: "Alpha Grand Hotel",
      createdAt: oldDate,
      bookingStatus: "confirmed",
      paymentStatus: "paid",
      paymentOption: "full",
      pricing: { totalPrice: 7000 },
      cashfreePayments: [{ amount: 7000, status: "SUCCESS", paidAt: oldDate.toISOString() }],
    });

    // Query last 7 days -> Old booking should NOT be included
    const req7d = createReq("http://localhost:3000/api/owner/revenue?range=last7d", tokenOwnerA);
    const res7d = await getRevenueOverview(req7d);
    const json7d = await res7d.json();
    assert.strictEqual(json7d.kpis.grossBookingValue, 15000, "Old booking must not be in last7d");

    // Query last 6 months -> Old booking SHOULD be included (15,000 + 7,000 = 22,000)
    const req6m = createReq("http://localhost:3000/api/owner/revenue?range=last6m", tokenOwnerA);
    const res6m = await getRevenueOverview(req6m);
    const json6m = await res6m.json();
    assert.strictEqual(json6m.kpis.grossBookingValue, 22000, "Old booking must be included in last6m");
  });

  await test("Test 15: Time-series chart buckets are constructed properly", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue?range=thisMonth", tokenOwnerA);
    const res = await getRevenueOverview(req);
    const json = await res.json();

    assert(Array.isArray(json.chartData));
    assert(json.chartData.length > 0);
    const totalFromBuckets = json.chartData.reduce((acc: number, d: any) => acc + d.grossBookingValue, 0);
    assert.strictEqual(totalFromBuckets, 15000, "Chart bucket sum must equal gross booking value for thisMonth");
  });

  // -------------------------------------------------------------------------
  // SECTION 4: TRANSACTIONS LEDGER API (/api/owner/revenue/transactions)
  // -------------------------------------------------------------------------
  console.log("\n--- Section 4: Financial Transactions Ledger API ---");

  await test("Test 16: Paginated transactions returned with proper recipient mapping", async () => {
    const req = createReq("http://localhost:3000/api/owner/revenue/transactions?page=1&limit=10", tokenOwnerA);
    const res = await getRevenueTransactions(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    assert(Array.isArray(json.transactions));
    assert(json.transactions.length >= 2);
    // Find front-desk cash transaction from Booking A2
    const deskTxn = json.transactions.find((t: any) => t.channel === "FRONT_DESK_CASH");
    assert(deskTxn, "Front desk cash transaction must be listed");
    assert.strictEqual(deskTxn.recipient, "PROPERTY_OWNER", "Front desk cash recipient must be PROPERTY_OWNER");

    // Find Cashfree transaction
    const onlineTxn = json.transactions.find((t: any) => t.channel === "CASHFREE");
    assert(onlineTxn, "Online transaction must be listed");
    assert.strictEqual(onlineTxn.recipient, "YATRA_EXPERTZ", "Cashfree recipient must be YATRA_EXPERTZ");
  });

  await test("Test 17: Filter transactions by type and channel", async () => {
    const req = createReq(
      "http://localhost:3000/api/owner/revenue/transactions?channel=FRONT_DESK_CASH",
      tokenOwnerA
    );
    const res = await getRevenueTransactions(req);
    const json = await res.json();
    assert(json.transactions.every((t: any) => t.channel === "FRONT_DESK_CASH"));
  });

  await test("Test 18: Search filter matches customer or reference", async () => {
    const req = createReq(
      "http://localhost:3000/api/owner/revenue/transactions?search=Anita",
      tokenOwnerA
    );
    const res = await getRevenueTransactions(req);
    const json = await res.json();
    assert.strictEqual(json.transactions.length, 2); // 1 online (750) + 1 desk (4250)
    assert(json.transactions.every((t: any) => t.customerName.includes("Anita")));
  });

  // -------------------------------------------------------------------------
  // SECTION 5: SETTLEMENT LEDGER APIS (/api/owner/settlements)
  // -------------------------------------------------------------------------
  console.log("\n--- Section 5: Settlement Ledger APIs ---");

  // Create settlement for Owner A
  const settlementA_Id = new ObjectId("650000000000000000003001");
  await settlementColl.insertOne({
    _id: settlementA_Id,
    settlementReference: "SETTLE-A-001",
    ownerId: ownerA_Id,
    propertyIds: [propertyA1_Id],
    status: "SETTLED",
    eligibleGrossAmount: 10000,
    platformCommissionDeductions: 1000,
    otherDeductions: 0,
    netSettlementAmount: 9000,
    bookingCount: 1,
    bookingAllocations: [
      {
        bookingId: bookingA1_Id,
        bookingReference: "YATRA-REV-A1",
        propertyName: "Alpha Grand Hotel",
        checkInDate: "2026-11-20",
        checkOutDate: "2026-11-22",
        grossBookingAmount: 10000,
        onlineCollectedAmount: 10000,
        directPropertyCollectedAmount: 0,
        platformCommission: 1000,
        netOwnerAllocation: 9000,
      },
    ],
    utrReference: "SBI123456789098",
    settlementDate: new Date(),
    bankAccountSummary: {
      bankName: "State Bank of India",
      maskedAccountNumber: "••••••••1234",
      ifsc: "SBIN0001234",
    },
    createdAt: new Date(),
  });

  await test("Test 19: List settlements with masked UTR references", async () => {
    const req = createReq("http://localhost:3000/api/owner/settlements", tokenOwnerA);
    const res = await getSettlements(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    assert.strictEqual(json.settlements.length, 1);
    const s = json.settlements[0];
    assert.strictEqual(s.settlementReference, "SETTLE-A-001");
    assert.strictEqual(s.netSettlementAmount, 9000);
    assert(s.utrReference.includes("***"), "UTR reference must be masked for security in list view");
  });

  await test("Test 20: Settlement detail route returns multi-booking allocation breakdown", async () => {
    const req = createReq(
      `http://localhost:3000/api/owner/settlements/${settlementA_Id.toString()}`,
      tokenOwnerA
    );
    const res = await getSettlementDetail(req, { params: { id: settlementA_Id.toString() } });
    assert.strictEqual(res.status, 200);
    const json = await res.json();

    assert.strictEqual(json.settlement.settlementReference, "SETTLE-A-001");
    assert.strictEqual(json.settlement.bookingAllocations.length, 1);
    const alloc = json.settlement.bookingAllocations[0];
    assert.strictEqual(alloc.bookingReference, "YATRA-REV-A1");
    assert.strictEqual(alloc.grossBookingAmount, 10000);
    assert.strictEqual(alloc.platformCommission, 1000);
    assert.strictEqual(alloc.netOwnerAllocation, 9000);
  });

  // -------------------------------------------------------------------------
  // SECTION 6: FINANCIAL CSV STATEMENT EXPORT & FORMULA INJECTION SANITIZATION
  // -------------------------------------------------------------------------
  console.log("\n--- Section 6: CSV Statement Export & Formula Injection Sanitization ---");

  await test("Test 21: CSV statement export returns valid CSV with sanitized cells", async () => {
    // Add a booking with a malicious formula injection attempt in customer name
    await bookingColl.insertOne({
      _id: new ObjectId("650000000000000000001098"),
      bookingReference: "YATRA-INJECT-1",
      propertyId: propertyA1_Id,
      propertyName: "Alpha Grand Hotel",
      guestName: "=cmd|' /C calc'!A0",
      customerName: "=cmd|' /C calc'!A0",
      bookingStatus: "confirmed",
      paymentStatus: "paid",
      createdAt: new Date(),
      pricing: { totalPrice: 3000 },
      cashfreePayments: [{ amount: 3000, status: "SUCCESS" }],
    });

    const req = createReq("http://localhost:3000/api/owner/revenue/export?range=thisMonth", tokenOwnerA);
    const res = await getRevenueExport(req);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get("content-type"), "text/csv; charset=utf-8");

    const csvText = await res.text();
    // Check header
    assert(csvText.includes("Booking Reference") && csvText.includes("Gross Booking Value (INR)"));
    // Verify formula character '=' in customerName was neutralized with leading single quote "'"
    assert(csvText.includes("''=cmd|' /C calc'!A0") || csvText.includes("'=cmd|' /C calc'!A0"), "Formula injection must be prepended with a single quote");
  });

  // -------------------------------------------------------------------------
  // SUMMARY
  // -------------------------------------------------------------------------
  console.log("\n=======================================================");
  console.log(`   TEST EXECUTION COMPLETE: ${passed} PASSED, ${failed} FAILED   `);
  console.log("=======================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runStep5Tests().catch((err) => {
  console.error("Fatal test error:", err);
  process.exit(1);
});
