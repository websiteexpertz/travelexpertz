/**
 * Comprehensive Step 4 Test Suite: Booking Details, Payment Status & Stay Management
 * Validates authentication, cross-tenant security, search & filters, financial accuracy,
 * stay lifecycles, and document streaming integration.
 */

import assert from "assert";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
process.env.JWT_SECRET = "test_jwt_secret_step4_key_456";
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
    if (!query || Object.keys(query).length === 0) return true;

    for (const [k, v] of Object.entries(query)) {
      if (k === "$or") {
        if (!Array.isArray(v) || !v.some((sub: any) => this.matchesQuery(doc, sub))) {
          return false;
        }
      } else if (k === "$and") {
        if (!Array.isArray(v) || !v.every((sub: any) => this.matchesQuery(doc, sub))) {
          return false;
        }
      } else if (k === "_id") {
        if (doc._id?.toString() !== v?.toString()) return false;
      } else if (k === "ownerId") {
        const vAny = v as any;
        if (vAny?.$in) {
          const inList = vAny.$in.map((id: any) => id.toString());
          if (!inList.includes(doc.ownerId?.toString())) return false;
        } else if (doc.ownerId?.toString() !== v?.toString()) {
          return false;
        }
      } else if (k === "hotelId" || k === "homestayId") {
        const vAny = v as any;
        if (vAny?.$in) {
          const inList = vAny.$in.map((id: any) => id.toString());
          if (!inList.includes(doc[k]?.toString())) return false;
        } else if (doc[k]?.toString() !== v?.toString()) {
          return false;
        }
      } else if (k === "bookingStatus") {
        const vAny = v as any;
        if (vAny?.$ne) {
          if (doc.bookingStatus === vAny.$ne) return false;
        } else if (doc.bookingStatus !== v) {
          return false;
        }
      } else if (k === "stayStatus") {
        const vAny = v as any;
        if (vAny?.$nin) {
          if (vAny.$nin.includes(doc.stayStatus)) return false;
        } else if (doc.stayStatus !== v) {
          return false;
        }
      } else if (k === "paymentStatus") {
        const vAny = v as any;
        if (vAny?.$in) {
          if (!vAny.$in.includes(doc.paymentStatus)) return false;
        } else if (doc.paymentStatus !== v) {
          return false;
        }
      } else if (v instanceof RegExp) {
        if (!v.test(String(doc[k] || ""))) return false;
      } else if (typeof v === "object" && v !== null) {
        const vObj = v as any;
        if (vObj.$gte && new Date(doc[k]) < new Date(vObj.$gte)) return false;
        if (vObj.$lte && new Date(doc[k]) > new Date(vObj.$lte)) return false;
        if (vObj.$gt && (Number(doc[k]) || 0) <= Number(vObj.$gt)) return false;
      } else if (doc[k] !== v) {
        return false;
      }
    }
    return true;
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

const mockDbInstance = new MockDb();

// Override db getter
const dbModule = require("@/lib/db");
dbModule.getDb = async () => mockDbInstance;

// Import APIs to test
const { GET: getOwnerBookings } = require("@/app/api/owner/bookings/route");
const { GET: getOwnerBookingById } = require("@/app/api/owner/bookings/[id]/route");

// Helper to create test JWT tokens
function createTestToken(payload: { id: string; email: string; role?: string }) {
  return jwt.sign(
    {
      userId: payload.id,
      id: payload.id,
      email: payload.email,
      role: payload.role || "owner",
    },
    process.env.JWT_SECRET!,
    { expiresIn: "1h" }
  );
}

// Test Suite Runner
async function runStep4Tests() {
  console.log("================================================================================");
  console.log("🌟 Yatra Expertz — Step 4 Booking Details & Stay Management Test Suite");
  console.log("================================================================================\n");

  let passed = 0;
  let failed = 0;

  const test = async (name: string, fn: () => Promise<void>) => {
    try {
      await fn();
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ [FAIL] ${name}`);
      console.error(`   Error: ${err.message}\n`);
      failed++;
    }
  };

  // Seed Isolated Fixture Data
  const ownerA_Id = new ObjectId("650000000000000000000001");
  const ownerB_Id = new ObjectId("650000000000000000000002");

  const hotelA_Id = new ObjectId("650000000000000000000010");
  const hotelB_Id = new ObjectId("650000000000000000000020");

  const propOwnersCol = mockDbInstance.collection("propertyowners");
  const usersCol = mockDbInstance.collection("users");
  const hotelsCol = mockDbInstance.collection("hotels");
  const ownerPropsCol = mockDbInstance.collection("ownerproperties");
  const bookingsCol = mockDbInstance.collection("bookings");
  const documentsCol = mockDbInstance.collection("booking_documents");

  // 1. Seed Owner A (in propertyowners)
  await propOwnersCol.insertOne({
    _id: ownerA_Id,
    email: "owner.a@yatraexpertz.com",
    ownerName: "Owner Alpha",
    role: "owner",
    verified: true,
  });

  // 2. Seed Owner B (in users)
  await usersCol.insertOne({
    _id: ownerB_Id,
    email: "owner.b@yatraexpertz.com",
    name: "Owner Beta",
    role: "owner",
  });

  // 3. Seed Properties
  await hotelsCol.insertOne({
    _id: hotelA_Id,
    ownerId: ownerA_Id,
    name: "Alpha Himalayan Resort",
    city: "Manali",
    rooms: [
      { id: "room-101", type: "Deluxe Mountain View", price: 3500 },
      { id: "room-102", type: "Presidential Suite", price: 7500 },
    ],
  });

  await hotelsCol.insertOne({
    _id: hotelB_Id,
    ownerId: ownerB_Id,
    name: "Beta Beach Villa",
    city: "Goa",
    rooms: [{ id: "room-201", type: "Ocean View", price: 5000 }],
  });

  // 4. Seed Bookings for Owner A
  const booking1_Id = new ObjectId("650000000000000000000100");
  await bookingsCol.insertOne({
    _id: booking1_Id,
    bookingReference: "YE-ALPHA-01",
    hotelId: hotelA_Id,
    roomId: "room-101",
    ownerId: ownerA_Id,
    guestName: "Rohan Sharma",
    guestEmail: "rohan@example.com",
    guestPhone: "+919876543210",
    checkin: new Date("2026-12-01"),
    checkout: new Date("2026-12-04"),
    nights: 3,
    guests: 2,
    basePrice: 10500,
    taxes: 1260,
    platformFee: 525,
    totalPrice: 12285,
    amountPaid: 12285,
    balanceDueAtHotel: 0,
    paymentOption: "full",
    paymentStatus: "paid",
    bookingStatus: "confirmed",
    stayStatus: "NOT_CHECKED_IN",
    billingStatus: "OPEN",
    createdAt: new Date("2026-11-20"),
  });

  const booking2_Id = new ObjectId("650000000000000000000200");
  await bookingsCol.insertOne({
    _id: booking2_Id,
    bookingReference: "YE-ALPHA-02",
    hotelId: hotelA_Id,
    roomId: "room-102",
    ownerId: ownerA_Id,
    guestName: "Priya Patel",
    guestEmail: "priya@example.com",
    guestPhone: "+919123456789",
    checkin: new Date("2026-12-10"),
    checkout: new Date("2026-12-12"),
    nights: 2,
    guests: 3,
    basePrice: 15000,
    taxes: 1800,
    platformFee: 750,
    totalPrice: 17550,
    amountPaid: 750,
    balanceDueAtHotel: 16800,
    paymentOption: "commission",
    paymentStatus: "paid",
    bookingStatus: "confirmed",
    stayStatus: "CHECKED_IN",
    actualCheckInAt: new Date("2026-12-10T14:30:00Z"),
    billingStatus: "OPEN",
    createdAt: new Date("2026-11-22"),
  });

  // Seed Booking for Owner B (to test cross-owner isolation)
  const bookingB_Id = new ObjectId("650000000000000000000300");
  await bookingsCol.insertOne({
    _id: bookingB_Id,
    bookingReference: "YE-BETA-01",
    hotelId: hotelB_Id,
    roomId: "room-201",
    ownerId: ownerB_Id,
    guestName: "Amit Verma",
    guestEmail: "amit@example.com",
    totalPrice: 10000,
    amountPaid: 10000,
    paymentStatus: "paid",
    bookingStatus: "confirmed",
    stayStatus: "CHECKED_OUT",
    billingStatus: "FINALIZED",
    finalInvoiceNumber: "INV-2026-00099",
    createdAt: new Date("2026-11-25"),
  });

  // Seed Booking Documents for booking1
  await documentsCol.insertOne({
    bookingId: String(booking1_Id),
    bookingReference: "YE-ALPHA-01",
    documentType: "booking_voucher",
    documentNumber: "VOUCHER-ALPHA-01",
    status: "VALID",
    createdAt: new Date("2026-11-20"),
  });

  const tokenOwnerA = createTestToken({
    id: ownerA_Id.toString(),
    email: "owner.a@yatraexpertz.com",
  });

  const tokenOwnerB = createTestToken({
    id: ownerB_Id.toString(),
    email: "owner.b@yatraexpertz.com",
  });

  // ============================================================================
  // Test Cases
  // ============================================================================

  await test("1. Auth: Rejects unauthenticated request without token (401)", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings");
    const res = await getOwnerBookings(req);
    assert.strictEqual(res.status, 401);
  });

  await test("2. Auth: Rejects requests with tampered token (401)", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings", {
      headers: { Authorization: "Bearer invalid.fake.token" },
    });
    const res = await getOwnerBookings(req);
    assert.strictEqual(res.status, 401);
  });

  await test("3. Auth: Reconciles owner identity across propertyowners collection", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookings(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.bookings.length, 2);
  });

  await test("4. Auth: Reconciles owner identity across users collection", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings", {
      headers: { Authorization: `Bearer ${tokenOwnerB}` },
    });
    const res = await getOwnerBookings(req);
    assert.strictEqual(res.status, 200);
    const json = await res.json();
    assert.strictEqual(json.success, true);
    assert.strictEqual(json.bookings.length, 1);
    assert.strictEqual(json.bookings[0].bookingReference, "YE-BETA-01");
  });

  await test("5. Security: Cross-owner booking access is rejected with 403 Forbidden", async () => {
    // Owner A attempts to access Owner B's booking
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${bookingB_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: bookingB_Id.toString() }),
    });
    assert.strictEqual(res.status, 403);
    const json = await res.json();
    assert.match(json.error, /Forbidden/i);
  });

  await test("6. Query: Summary counts accurately aggregate owner bookings", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookings(req);
    const json = await res.json();
    assert.strictEqual(json.counts.total, 2);
    assert.strictEqual(json.counts.confirmed, 2);
    assert.strictEqual(json.counts.checkedIn, 1);
  });

  await test("7. Query: Search filter matches booking reference or guest name", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings?search=Rohan", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookings(req);
    const json = await res.json();
    assert.strictEqual(json.bookings.length, 1);
    assert.strictEqual(json.bookings[0].guestName, "Rohan Sharma");
  });

  await test("8. Query: Property filter isolates bookings to the selected property", async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/owner/bookings?propertyId=${hotelA_Id}`,
      { headers: { Authorization: `Bearer ${tokenOwnerA}` } }
    );
    const res = await getOwnerBookings(req);
    const json = await res.json();
    assert.strictEqual(json.bookings.length, 2);
  });

  await test("9. Query: Date range filters constrain check-in dates", async () => {
    const req = new NextRequest(
      "http://localhost:3000/api/owner/bookings?checkInFrom=2026-12-05",
      { headers: { Authorization: `Bearer ${tokenOwnerA}` } }
    );
    const res = await getOwnerBookings(req);
    const json = await res.json();
    assert.strictEqual(json.bookings.length, 1);
    assert.strictEqual(json.bookings[0].bookingReference, "YE-ALPHA-02");
  });

  await test("10. Query: Server-side pagination bounds limit and calculates totalPages", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/bookings?limit=1&page=1", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookings(req);
    const json = await res.json();
    assert.strictEqual(json.bookings.length, 1);
    assert.strictEqual(json.pagination.page, 1);
    assert.strictEqual(json.pagination.limit, 1);
    assert.strictEqual(json.pagination.totalPages, 2);
  });

  await test("11. Financial: Fully paid booking derives paymentStatus 'paid' and outstandingAmount 0", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking1_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking1_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.payment.status, "paid");
    assert.strictEqual(json.data.payment.summary.outstandingAmount, 0);
    assert.strictEqual(json.data.payment.summary.amountReceived, 12285);
  });

  await test("12. Financial: Advance payment (commission) derives 'partially_paid' and exposes balanceDueAtHotel", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking2_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking2_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.payment.status, "partially_paid");
    assert.strictEqual(json.data.payment.summary.outstandingAmount, 16800);
    assert.strictEqual(json.data.payment.summary.onlineReceived, 750);
  });

  await test("13. Financial: Unpaid booking derives 'unpaid' with balance equals total amount", async () => {
    const unpaidBookingId = new ObjectId("650000000000000000000400");
    await bookingsCol.insertOne({
      _id: unpaidBookingId,
      bookingReference: "YE-ALPHA-UNPAID",
      hotelId: hotelA_Id,
      ownerId: ownerA_Id,
      guestName: "Vikas Singh",
      totalPrice: 4000,
      amountPaid: 0,
      paymentStatus: "unpaid",
      bookingStatus: "pending",
      createdAt: new Date(),
    });

    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${unpaidBookingId}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: unpaidBookingId.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.payment.status, "unpaid");
    assert.strictEqual(json.data.payment.summary.outstandingAmount, 4000);
  });

  await test("14. Financial: Historical pricing snapshots (basePrice, taxes, platformFee) are preserved", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking1_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking1_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.payment.breakdown.basePrice, 10500);
    assert.strictEqual(json.data.payment.breakdown.taxes, 1260);
    assert.strictEqual(json.data.payment.breakdown.platformFee, 525);
    assert.strictEqual(json.data.payment.breakdown.totalPrice, 12285);
  });

  await test("15. Financial: Full refund derives 'refunded' status and records refund amount", async () => {
    const refundedBookingId = new ObjectId("650000000000000000000500");
    await bookingsCol.insertOne({
      _id: refundedBookingId,
      bookingReference: "YE-ALPHA-REFUND",
      hotelId: hotelA_Id,
      ownerId: ownerA_Id,
      guestName: "Sunil Nair",
      totalPrice: 6000,
      amountPaid: 6000,
      refundStatus: "full",
      refundAmount: 6000,
      refundReference: "REF-123456",
      paymentStatus: "refunded",
      bookingStatus: "cancelled",
      createdAt: new Date(),
    });

    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${refundedBookingId}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: refundedBookingId.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.payment.status, "refunded");
    assert.strictEqual(json.data.payment.summary.refundedAmount, 6000);
  });

  await test("16. Stay: Stay status and check-in eligibility is accurately calculated", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking1_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking1_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.stay.stayStatus, "NOT_CHECKED_IN");
    assert.strictEqual(json.data.stay.canCheckIn, true);
    assert.strictEqual(json.data.stay.canCheckOut, false);
  });

  await test("17. Stay: Checked-in booking enables checkout action", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking2_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking2_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.stay.stayStatus, "CHECKED_IN");
    assert.strictEqual(json.data.stay.canCheckIn, false);
    assert.strictEqual(json.data.stay.canCheckOut, true);
    assert.ok(json.data.stay.actualCheckInAt);
  });

  await test("18. Stay: Checked-out booking enables billing finalization", async () => {
    const checkedOutBookingId = new ObjectId("650000000000000000000600");
    await bookingsCol.insertOne({
      _id: checkedOutBookingId,
      bookingReference: "YE-ALPHA-CHECKEDOUT",
      hotelId: hotelA_Id,
      ownerId: ownerA_Id,
      guestName: "Deepak Joshi",
      stayStatus: "CHECKED_OUT",
      billingStatus: "OPEN",
      createdAt: new Date(),
    });

    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${checkedOutBookingId}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: checkedOutBookingId.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.stay.canFinalizeBilling, true);
  });

  await test("19. Documents: Exposes booking voucher download when present", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking1_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking1_Id.toString() }),
    });
    const json = await res.json();
    assert.ok(json.data.documents.voucher);
    assert.strictEqual(json.data.documents.voucher.documentNumber, "VOUCHER-ALPHA-01");
    assert.match(json.data.documents.voucher.downloadUrl, /\/api\/bookings\/.*\/documents\/.*/);
  });

  await test("20. Documents: Hides final invoice before finalization with standard notice", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/bookings/${booking1_Id}`, {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const res = await getOwnerBookingById(req, {
      params: Promise.resolve({ id: booking1_Id.toString() }),
    });
    const json = await res.json();
    assert.strictEqual(json.data.documents.isInvoiceAvailable, false);
    assert.match(json.data.documents.invoiceNotice, /Final invoice will be available after billing finalization/i);
  });

  console.log("\n================================================================================");
  console.log(`📊 Test Summary: ${passed} Passed | ${failed} Failed`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runStep4Tests().catch((err) => {
  console.error("Test Suite Runner Uncaught Exception:", err);
  process.exit(1);
});
