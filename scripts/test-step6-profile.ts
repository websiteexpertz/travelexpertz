/**
 * Comprehensive Step 6 Test Suite: My Profile & Owner Information Management
 * Validates:
 * 1. Owner authentication, identity reconciliation & protected fields
 * 2. Personal profile retrieval, dynamic completion calculation, phone masking
 * 3. Personal details update & validation (name, secondary phone, languages)
 * 4. Profile photograph upload (magic bytes JPEG/PNG/WebP, size limit) & deletion
 * 5. Property address retrieval, validation, cross-tenant authorization
 * 6. Property contact person management, synchronization with host fields, authorization
 */

import assert from "assert";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
process.env.JWT_SECRET = "test_jwt_secret_step6_key_12345";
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

  async updateOne(filter: any, update: any) {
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

      if (key === "_id" && (doc._id instanceof ObjectId || val instanceof ObjectId)) {
        if (String(doc._id) !== String(val)) return false;
        continue;
      }

      if (doc[key] !== val) {
        return false;
      }
    }
    return true;
  }
}

// Mock GridFS Bucket
class MockGridFSBucket {
  public files = new MockCollection();

  find(query: any) {
    return this.files.find(query);
  }

  openUploadStream(filename: string, options: any = {}) {
    const id = new ObjectId();
    const self = this;
    const stream: any = {
      id,
      listeners: {} as Record<string, Function[]>,
      on: (event: string, fn: Function) => {
        if (!stream.listeners[event]) stream.listeners[event] = [];
        stream.listeners[event].push(fn);
        return stream;
      },
      end: (buffer?: Buffer) => {
        self.files.insertOne({
          _id: id,
          filename,
          metadata: options.metadata || {},
          length: buffer ? buffer.length : 0,
          uploadDate: new Date(),
        });
        if (stream.listeners["finish"]) {
          stream.listeners["finish"].forEach((fn: Function) => fn());
        }
      },
    };
    return stream;
  }

  async delete(id: ObjectId) {
    return this.files.deleteOne({ _id: id });
  }
}

const mockDbState = {
  propertyowners: new MockCollection(),
  users: new MockCollection(),
  ownerproperties: new MockCollection(),
  hotels: new MockCollection(),
  homestays: new MockCollection(),
  gridfsBucket: new MockGridFSBucket(),
};

// Wire Mock Database to @/lib/db
const dbModule = require("@/lib/db");
dbModule.getDb = async () => ({
  collection: (name: string) => {
    if (name === "propertyowners") return mockDbState.propertyowners;
    if (name === "users") return mockDbState.users;
    if (name === "ownerproperties") return mockDbState.ownerproperties;
    if (name === "hotels") return mockDbState.hotels;
    if (name === "homestays") return mockDbState.homestays;
    return new MockCollection();
  },
});
dbModule.getGridFSBucket = async () => mockDbState.gridfsBucket;

// Import APIs to test
const { GET: getProfile, PATCH: patchProfile } = require("@/app/api/owner/profile/route");
const { POST: uploadImage, DELETE: deleteImage } = require("@/app/api/owner/profile/image/route");
const { GET: getProfileProperties } = require("@/app/api/owner/profile/properties/route");
const { GET: getAddress, PATCH: patchAddress } = require("@/app/api/owner/properties/[id]/address/route");
const { GET: getContact, PATCH: patchContact } = require("@/app/api/owner/properties/[id]/contact/route");
const {
  calculateProfileCompletion,
  maskPhoneNumber,
} = require("@/lib/services/owner-profile");

// Test Fixtures
const owner1Id = new ObjectId();
const owner2Id = new ObjectId();
const prop1Id = new ObjectId();
const prop2Id = new ObjectId();

const owner1Token = jwt.sign(
  { userId: String(owner1Id), email: "ramesh@example.com", role: "owner" },
  process.env.JWT_SECRET!
);

const owner2Token = jwt.sign(
  { userId: String(owner2Id), email: "suresh@example.com", role: "owner" },
  process.env.JWT_SECRET!
);

function makeReq(url: string, token: string | null, method = "GET", body?: any, isMultipart = false): NextRequest {
  const headers: Record<string, string> = {};
  if (token) headers["authorization"] = `Bearer ${token}`;
  if (body && !isMultipart) headers["content-type"] = "application/json";

  const init: any = {
    method,
    headers,
  };
  if (body) {
    init.body = isMultipart ? body : JSON.stringify(body);
  }

  return new NextRequest(new URL(url, "http://localhost:3000"), init);
}

// Reset Database Fixtures
async function resetDb() {
  mockDbState.propertyowners.docs.clear();
  mockDbState.users.docs.clear();
  mockDbState.ownerproperties.docs.clear();
  mockDbState.hotels.docs.clear();
  mockDbState.homestays.docs.clear();
  mockDbState.gridfsBucket.files.docs.clear();

  // Seed Owner 1
  await mockDbState.propertyowners.insertOne({
    _id: owner1Id,
    email: "ramesh@example.com",
    ownerName: "Ramesh Sharma",
    fullName: "Ramesh Sharma",
    phone: "9876543210",
    secondaryPhone: "",
    languages: ["Hindi", "English"],
    profileImage: "",
    businessName: "Himalayan Retreats",
    businessType: "hotel",
    verified: false,
    active: true,
    createdAt: new Date(),
  });

  // Seed Owner 2
  await mockDbState.propertyowners.insertOne({
    _id: owner2Id,
    email: "suresh@example.com",
    ownerName: "Suresh Verma",
    fullName: "Suresh Verma",
    phone: "9812345678",
    languages: ["Hindi"],
    profileImage: "",
    businessName: "Verma Homestays",
    businessType: "homestay",
    verified: false,
    active: true,
    createdAt: new Date(),
  });

  // Seed Property 1 owned by Owner 1
  await mockDbState.ownerproperties.insertOne({
    _id: prop1Id,
    ownerId: owner1Id,
    propertyName: "Hotel Pine View",
    propertyType: "hotel",
    status: "approved",
    address: "Mall Road, Near Bus Stand",
    city: "Manali",
    state: "Himachal Pradesh",
    pincode: "175131",
    landmark: "Mall Road",
    location: "Manali, Himachal Pradesh",
    hostName: "Ramesh Sharma",
    hostPhone: "9876543210",
    hostEmail: "ramesh@example.com",
    contactPerson: {
      name: "Ramesh Sharma",
      designation: "Owner",
      phone: "9876543210",
      secondaryPhone: "",
      email: "ramesh@example.com",
    },
    createdAt: new Date(),
  });

  // Seed Property 2 owned by Owner 2
  await mockDbState.ownerproperties.insertOne({
    _id: prop2Id,
    ownerId: owner2Id,
    propertyName: "River View Homestay",
    propertyType: "homestay",
    status: "approved",
    address: "Tapovan, Rishikesh",
    city: "Rishikesh",
    state: "Uttarakhand",
    pincode: "249192",
    hostName: "Suresh Verma",
    hostPhone: "9812345678",
    contactPerson: {
      name: "Suresh Verma",
      designation: "Owner",
      phone: "9812345678",
    },
    createdAt: new Date(),
  });
}

async function runTestSuite() {
  console.log("=======================================================");
  console.log("   STEP 6 TEST SUITE: MY PROFILE & OWNER MANAGEMENT    ");
  console.log("=======================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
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

  await test("Reject unauthenticated requests with 401", async () => {
    const req = makeReq("/api/owner/profile", null);
    const res = await getProfile(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Reject invalid or tampered JWT token with 401", async () => {
    const req = makeReq("/api/owner/profile", "invalid.jwt.token.string");
    const res = await getProfile(req);
    assert.strictEqual(res.status, 401);
  });

  await test("Reject deactivated owner account with 403", async () => {
    const deactivatedId = new ObjectId();
    await mockDbState.propertyowners.insertOne({
      _id: deactivatedId,
      email: "blocked@example.com",
      active: false,
    });
    const deactToken = jwt.sign(
      { userId: String(deactivatedId), email: "blocked@example.com", role: "owner" },
      process.env.JWT_SECRET!
    );
    const req = makeReq("/api/owner/profile", deactToken);
    const res = await getProfile(req);
    assert.strictEqual(res.status, 403);
  });

  // ---------------------------------------------------------------------------
  // SECTION 2: PERSONAL PROFILE RETRIEVAL & COMPLETION
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 2: Personal Profile Retrieval & Completion ---");

  await test("Authoritative owner profile retrieval with correct fields", async () => {
    const req = makeReq("/api/owner/profile", owner1Token);
    const res = await getProfile(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.email, "ramesh@example.com");
    assert.strictEqual(data.fullName, "Ramesh Sharma");
    assert.strictEqual(data.ownerId, `YE-OWN-${String(owner1Id).slice(-6).toUpperCase()}`);
    assert.strictEqual(data.hasProperties, true);
    assert.strictEqual(data.propertiesCount, 1);
  });

  await test("Phone masking correctly masks digits preserving last 4", async () => {
    const masked = maskPhoneNumber("9876543210");
    assert.strictEqual(masked, "******3210");

    const req = makeReq("/api/owner/profile", owner1Token);
    const res = await getProfile(req);
    const data = await res.json();
    assert.strictEqual(data.maskedPhone, "******3210");
  });

  await test("Completion calculation: 0-properties owner is NOT penalized", async () => {
    const statsNoProps = {
      hasProperties: false,
      count: 0,
      hasAddressConfigured: false,
      hasContactConfigured: false,
    };
    const ownerData = {
      ownerName: "Deepak Rawat",
      email: "deepak@example.com",
      phone: "9876500000",
      profileImage: "/api/files/test-img",
      languages: ["Hindi", "English"],
    };
    const completion = calculateProfileCompletion(ownerData, statsNoProps);
    assert.strictEqual(completion.percentage, 100);
    assert.strictEqual(completion.breakdown.propertyAddress, "not_applicable");
    assert.strictEqual(completion.breakdown.propertyContact, "not_applicable");
  });

  await test("Unverified account displays verified: false and no false KYC badge", async () => {
    const req = makeReq("/api/owner/profile", owner1Token);
    const res = await getProfile(req);
    const data = await res.json();
    assert.strictEqual(data.verified, false);
    assert.strictEqual(data.kycStatus, "not_verified");
  });

  // ---------------------------------------------------------------------------
  // SECTION 3: PERSONAL DETAILS UPDATES & FIELD PROTECTION
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 3: Personal Details Updates & Field Protection ---");

  await test("Update full name successfully with whitespace normalization", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      fullName: "   Ramesh    Chandra   Sharma   ",
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.profile.fullName, "Ramesh Chandra Sharma");

    // Verify persisted in DB
    const updated = await mockDbState.propertyowners.findOne({ _id: owner1Id });
    assert.strictEqual(updated.fullName, "Ramesh Chandra Sharma");
  });

  await test("Full name validation: rejects name shorter than 2 chars", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      fullName: "R",
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error.includes("2 characters"));
  });

  await test("Full name validation: rejects name exceeding 80 chars", async () => {
    const longName = "A".repeat(85);
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      fullName: longName,
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 400);
  });

  await test("Secondary phone update: accepts valid phone format", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      secondaryPhone: "+91 9811223344",
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.profile.secondaryPhone, "+91 9811223344");
  });

  await test("Secondary phone validation: rejects invalid format", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      secondaryPhone: "not-a-phone-number",
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 400);
  });

  await test("Multi-select languages: deduplication and title-casing", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      languages: ["hindi", "HINDI", "english", "punjabi", "  Garhwali  "],
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.deepStrictEqual(data.profile.languages, ["Hindi", "English", "Punjabi", "Garhwali"]);
  });

  await test("Security: Rejects modification of protected authentication fields", async () => {
    const req = makeReq("/api/owner/profile", owner1Token, "PATCH", {
      email: "hacked@example.com",
      role: "admin",
      verified: true,
      commissionRate: 0,
    });
    const res = await patchProfile(req);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error.includes("protected"));
  });

  // ---------------------------------------------------------------------------
  // SECTION 4: PROFILE PHOTOGRAPH MANAGEMENT
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 4: Profile Photograph Management ---");

  await test("Upload valid JPEG photo with magic bytes FF D8 FF", async () => {
    // Construct JPEG bytes (FF D8 FF E0 + dummy padding)
    const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const blob = new Blob([jpegBytes], { type: "image/jpeg" });
    const formData = new FormData();
    formData.append("file", blob, "avatar.jpg");

    const req = makeReq("/api/owner/profile/image", owner1Token, "POST", formData, true);
    const res = await uploadImage(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert(data.profileImage.startsWith("/api/files/"));

    // Check DB updated
    const updated = await mockDbState.propertyowners.findOne({ _id: owner1Id });
    assert.strictEqual(updated.profileImage, data.profileImage);
  });

  await test("Upload valid PNG photo with magic bytes 89 50 4E 47", async () => {
    const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const blob = new Blob([pngBytes], { type: "image/png" });
    const formData = new FormData();
    formData.append("file", blob, "avatar.png");

    const req = makeReq("/api/owner/profile/image", owner1Token, "POST", formData, true);
    const res = await uploadImage(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert(data.profileImage.startsWith("/api/files/"));
  });

  await test("Reject non-image file with forged extension (magic byte check)", async () => {
    // Text file renamed to avatar.jpg
    const textBytes = Buffer.from("THIS IS A TEXT FILE NOT AN IMAGE");
    const blob = new Blob([textBytes], { type: "image/jpeg" });
    const formData = new FormData();
    formData.append("file", blob, "avatar.jpg");

    const req = makeReq("/api/owner/profile/image", owner1Token, "POST", formData, true);
    const res = await uploadImage(req);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error.includes("Invalid image format"));
  });

  await test("Reject oversized file exceeding 5MB limit", async () => {
    // 6MB buffer
    const largeBuffer = Buffer.alloc(6 * 1024 * 1024);
    largeBuffer[0] = 0xff;
    largeBuffer[1] = 0xd8;
    largeBuffer[2] = 0xff;
    const blob = new Blob([largeBuffer], { type: "image/jpeg" });
    const formData = new FormData();
    formData.append("file", blob, "huge.jpg");

    const req = makeReq("/api/owner/profile/image", owner1Token, "POST", formData, true);
    const res = await uploadImage(req);
    assert.strictEqual(res.status, 400);
    const data = await res.json();
    assert(data.error.includes("exceeds limit"));
  });

  await test("Remove profile photograph deletes image URL and file", async () => {
    const req = makeReq("/api/owner/profile/image", owner1Token, "DELETE");
    const res = await deleteImage(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.profileImage, "");

    const updated = await mockDbState.propertyowners.findOne({ _id: owner1Id });
    assert.strictEqual(updated.profileImage, "");
  });

  // ---------------------------------------------------------------------------
  // SECTION 5: PROPERTY ADDRESS MANAGEMENT
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 5: Property Address Management ---");

  await test("Retrieve authorized owner properties for address & contact", async () => {
    const req = makeReq("/api/owner/profile/properties", owner1Token);
    const res = await getProfileProperties(req);
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.count, 1);
    assert.strictEqual(data.properties[0].name, "Hotel Pine View");
    assert.strictEqual(data.properties[0].address.city, "Manali");
  });

  await test("Update property address successfully in canonical record", async () => {
    const req = makeReq(`/api/owner/properties/${prop1Id}/address`, owner1Token, "PATCH", {
      address: "Clubhouse Road, Old Manali",
      city: "Manali",
      state: "Himachal Pradesh",
      pincode: "175131",
      landmark: "Near Manu Temple",
    });
    const res = await patchAddress(req, { params: Promise.resolve({ id: String(prop1Id) }) });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.address.address, "Clubhouse Road, Old Manali");
    assert.strictEqual(data.address.landmark, "Near Manu Temple");

    // Verify DB record
    const updated = await mockDbState.ownerproperties.findOne({ _id: prop1Id });
    assert.strictEqual(updated.address, "Clubhouse Road, Old Manali");
  });

  await test("Address validation: Rejects missing city or street address", async () => {
    const req = makeReq(`/api/owner/properties/${prop1Id}/address`, owner1Token, "PATCH", {
      address: "123", // too short
      city: "",
      state: "Himachal Pradesh",
    });
    const res = await patchAddress(req, { params: Promise.resolve({ id: String(prop1Id) }) });
    assert.strictEqual(res.status, 400);
  });

  await test("Cross-tenant security: Rejects Owner 1 updating Owner 2 property address (403)", async () => {
    const req = makeReq(`/api/owner/properties/${prop2Id}/address`, owner1Token, "PATCH", {
      address: "Hacked Address Street",
      city: "Rishikesh",
      state: "Uttarakhand",
    });
    const res = await patchAddress(req, { params: Promise.resolve({ id: String(prop2Id) }) });
    assert.strictEqual(res.status, 403);
  });

  // ---------------------------------------------------------------------------
  // SECTION 6: PROPERTY CONTACT PERSON MANAGEMENT
  // ---------------------------------------------------------------------------
  console.log("\n--- Section 6: Property Contact Person Management ---");

  await test("Retrieve property contact person", async () => {
    const req = makeReq(`/api/owner/properties/${prop1Id}/contact`, owner1Token);
    const res = await getContact(req, { params: Promise.resolve({ id: String(prop1Id) }) });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.contactPerson.name, "Ramesh Sharma");
    assert.strictEqual(data.contactPerson.phone, "9876543210");
  });

  await test("Update property contact person & synchronize with host fields", async () => {
    const req = makeReq(`/api/owner/properties/${prop1Id}/contact`, owner1Token, "PATCH", {
      name: "Amit Negi",
      designation: "Front Desk Manager",
      phone: "9816000000",
      secondaryPhone: "9816000001",
      email: "frontdesk@pineview.com",
    });
    const res = await patchContact(req, { params: Promise.resolve({ id: String(prop1Id) }) });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.contactPerson.name, "Amit Negi");
    assert.strictEqual(data.contactPerson.designation, "Front Desk Manager");

    // Verify mirrored fields for vouchers
    const updated = await mockDbState.ownerproperties.findOne({ _id: prop1Id });
    assert.strictEqual(updated.hostName, "Amit Negi");
    assert.strictEqual(updated.hostPhone, "9816000000");
    assert.strictEqual(updated.hostEmail, "frontdesk@pineview.com");
  });

  await test("Contact validation: Rejects invalid phone number", async () => {
    const req = makeReq(`/api/owner/properties/${prop1Id}/contact`, owner1Token, "PATCH", {
      name: "Valid Name",
      phone: "123", // too short
    });
    const res = await patchContact(req, { params: Promise.resolve({ id: String(prop1Id) }) });
    assert.strictEqual(res.status, 400);
  });

  await test("Cross-tenant security: Rejects Owner 1 updating Owner 2 contact person (403)", async () => {
    const req = makeReq(`/api/owner/properties/${prop2Id}/contact`, owner1Token, "PATCH", {
      name: "Hacker Contact",
      phone: "9800000000",
    });
    const res = await patchContact(req, { params: Promise.resolve({ id: String(prop2Id) }) });
    assert.strictEqual(res.status, 403);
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
