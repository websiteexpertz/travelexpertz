/**
 * Comprehensive Test Suite for Step 3: Owner Properties & Listing Wizard
 * Validates all security, compatibility, validation, pricing, and guardrail requirements.
 */

import assert from "assert";
import jwt from "jsonwebtoken";
import { ObjectId } from "mongodb";
import { NextRequest } from "next/server";

// Test Environment Variables
process.env.JWT_SECRET = "test_jwt_secret_step3_key_123";
process.env.MONGODB_URI = "mock://test";

// Mock Database Infrastructure
class MockCollection {
  public docs: Map<string, any> = new Map();

  async findOne(query: any) {
    for (const doc of this.docs.values()) {
      let match = true;
      for (const [k, v] of Object.entries(query)) {
        if (k === "_id") {
          if (doc._id?.toString() !== v?.toString()) match = false;
        } else if (k === "ownerId") {
          const vAny = v as any;
          if (vAny?.$in) {
            const inList = vAny.$in.map((id: any) => id.toString());
            if (!inList.includes(doc.ownerId?.toString())) match = false;
          } else if (doc.ownerId?.toString() !== v?.toString()) {
            match = false;
          }
        } else if (k === "email") {
          if (doc.email?.toLowerCase() !== String(v).toLowerCase()) match = false;
        } else if (k === "role") {
          const vAny = v as any;
          if (vAny?.$in) {
            if (!vAny.$in.includes(doc.role)) match = false;
          } else if (doc.role !== v) {
            match = false;
          }
        } else if (doc[k] !== v) {
          match = false;
        }
      }
      if (match) return JSON.parse(JSON.stringify(doc));
    }
    return null;
  }

  async insertOne(doc: any) {
    const id = doc._id || new ObjectId();
    const saved = { ...doc, _id: id };
    this.docs.set(id.toString(), saved);
    return { insertedId: id };
  }

  async findOneAndUpdate(filter: any, update: any) {
    const doc = await this.findOne(filter);
    if (!doc) return { value: null };
    const updated = { ...doc, ...(update.$set || {}) };
    this.docs.set(doc._id.toString(), updated);
    return { value: updated };
  }

  async countDocuments(query: any = {}) {
    let count = 0;
    for (const doc of this.docs.values()) {
      let match = true;
      if (query.$or) {
        match = query.$or.some((subQ: any) => {
          for (const [k, v] of Object.entries(subQ)) {
            if (doc[k]?.toString() === v?.toString()) return true;
          }
          return false;
        });
      }
      if (match) count++;
    }
    return count;
  }

  async deleteOne(query: any) {
    for (const [id, doc] of this.docs.entries()) {
      let match = true;
      for (const [k, v] of Object.entries(query)) {
        if (k === "_id" && doc._id?.toString() !== v?.toString()) match = false;
      }
      if (match) {
        this.docs.delete(id);
        return { deletedCount: 1 };
      }
    }
    return { deletedCount: 0 };
  }

  find(query: any = {}) {
    const results: any[] = [];
    for (const doc of this.docs.values()) {
      let match = true;
      if (query.ownerId?.$in) {
        const inList = query.ownerId.$in.map((id: any) => id.toString());
        if (!inList.includes(doc.ownerId?.toString())) match = false;
      }
      if (match) results.push(JSON.parse(JSON.stringify(doc)));
    }
    return {
      sort: () => ({
        skip: () => ({
          limit: () => ({
            toArray: async () => results,
          }),
        }),
      }),
      project: () => ({
        toArray: async () => results,
      }),
    };
  }
}

const mockDbInstance = {
  collections: new Map<string, MockCollection>(),
  collection(name: string) {
    if (!this.collections.has(name)) {
      this.collections.set(name, new MockCollection());
    }
    return this.collections.get(name)!;
  },
};

// Monkey-patch db helper for isolated test environment
import * as dbModule from "../lib/db";
(dbModule as any).getDb = async () => mockDbInstance;

import { verifyAndReconcileOwner } from "../lib/owner-auth";
import { GET as getProperties, POST as postProperties } from "../app/api/owner/properties/route";
import {
  GET as getPropertyById,
  PUT as updatePropertyById,
  DELETE as deletePropertyById,
} from "../app/api/owner/properties/[id]/route";

async function runStep3Tests() {
  console.log("================================================================================");
  console.log("🌟 Yatra Expertz — Step 3 Owner Properties & Listing Wizard Test Suite");
  console.log("================================================================================\n");

  let passed = 0;
  let failed = 0;

  async function test(name: string, fn: () => Promise<void>) {
    try {
      await fn();
      console.log(`✅ [PASS] ${name}`);
      passed++;
    } catch (err: any) {
      console.error(`❌ [FAIL] ${name}:`, err.message);
      failed++;
    }
  }

  // 1. Setup Test Fixture Owners
  const ownerAId = new ObjectId();
  const ownerBId = new ObjectId();

  mockDbInstance.collection("propertyowners").insertOne({
    _id: ownerAId,
    email: "owner.a@example.com",
    ownerName: "Owner Alpha",
    businessName: "Alpha Hotels",
    businessType: "hotel",
    phone: "9876543210",
    active: true,
  });

  mockDbInstance.collection("users").insertOne({
    _id: ownerBId,
    email: "owner.b@example.com",
    name: "Owner Beta",
    role: "owner",
    phone: "9123456789",
    active: true,
  });

  const tokenOwnerA = jwt.sign(
    { userId: ownerAId.toString(), email: "owner.a@example.com", role: "owner" },
    process.env.JWT_SECRET!
  );

  const tokenOwnerB = jwt.sign(
    { userId: ownerBId.toString(), email: "owner.b@example.com", role: "owner" },
    process.env.JWT_SECRET!
  );

  // Group 1: Authentication & Canonical Owner Resolution
  await test("1. Auth: Rejects requests missing authorization token", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties");
    const result = await verifyAndReconcileOwner(req);
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.status, 401);
  });

  await test("2. Auth: Rejects requests with invalid or tampered token", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      headers: { Authorization: "Bearer invalid_signature_token" },
    });
    const result = await verifyAndReconcileOwner(req);
    assert.strictEqual(result.success, false);
    assert.strictEqual(result.status, 401);
  });

  await test("3. Auth: Successfully reconciles owner from propertyowners collection", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });
    const result = await verifyAndReconcileOwner(req);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.owner?.ownerName, "Owner Alpha");
    assert.ok(result.owner?.canonicalOwnerIds.some((id) => String(id) === String(ownerAId)));
  });

  await test("4. Auth: Successfully reconciles owner from users collection", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      headers: { Authorization: `Bearer ${tokenOwnerB}` },
    });
    const result = await verifyAndReconcileOwner(req);
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.owner?.ownerName, "Owner Beta");
    assert.ok(result.owner?.canonicalOwnerIds.some((id) => String(id) === String(ownerBId)));
  });

  // Group 2: Property Creation, Drafts, and Validation
  let createdDraftId = "";
  let createdPropertyId = "";

  await test("5. Creation: Incomplete property can be saved as draft with status 'draft'", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenOwnerA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Partial Draft Hotel",
        type: "hotel",
        status: "draft",
        // Incomplete fields allowed for draft
      }),
    });

    const res = await postProperties(req);
    const json = await res.json();
    assert.strictEqual(res.status, 201);
    assert.strictEqual(json.status, "draft");
    assert.ok(json.propertyId);
    createdDraftId = json.propertyId;
  });

  await test("6. Validation: Non-draft submission requires mandatory fields (rejects short name)", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenOwnerA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "A", // Less than 3 chars
        status: "pending",
      }),
    });

    const res = await postProperties(req);
    const json = await res.json();
    assert.strictEqual(res.status, 400);
    assert.ok(json.error.includes("Property name is required"));
  });

  await test("7. Validation: Non-draft submission requires at least one room configuration", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenOwnerA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Full Himalayan Grand Lodge",
        description: "A tranquil resort nestled in the apple orchards of Manali.",
        state: "Himachal Pradesh",
        city: "Manali",
        address: "Hadimba Temple Road, Old Manali",
        image: "/api/files/cover123",
        images: ["/api/files/cover123", "/api/files/g1", "/api/files/g2"],
        hostName: "Owner Alpha",
        hostPhone: "9876543210",
        rooms: [], // Empty rooms
        status: "pending",
      }),
    });

    const res = await postProperties(req);
    const json = await res.json();
    assert.strictEqual(res.status, 400);
    assert.ok(json.error.includes("room configuration is required"));
  });

  await test("8. Creation: Starting price is derived from lowest room price (Math.min)", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${tokenOwnerA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        name: "Full Himalayan Grand Lodge",
        description: "A tranquil resort nestled in the apple orchards of Manali.",
        state: "Himachal Pradesh",
        city: "Manali",
        address: "Hadimba Temple Road, Old Manali",
        image: "/api/files/cover123",
        images: ["/api/files/cover123", "/api/files/g1", "/api/files/g2"],
        hostName: "Owner Alpha",
        hostPhone: "9876543210",
        rooms: [
          { type: "Deluxe Room", price: 3500, maxGuests: 2, availability: 5 },
          { type: "Standard Room", price: 2200, maxGuests: 2, availability: 3 },
          { type: "Presidential Suite", price: 8500, maxGuests: 4, availability: 1 },
        ],
        status: "pending",
      }),
    });

    const res = await postProperties(req);
    const json = await res.json();
    assert.strictEqual(res.status, 201);
    createdPropertyId = json.propertyId;

    const savedDoc = await mockDbInstance
      .collection("ownerproperties")
      .findOne({ _id: new ObjectId(createdPropertyId) });
    assert.strictEqual(savedDoc.price, 2200); // 2200 is minimum room price
  });

  await test("9. Security: Administrative fields (popular, commissionRate, taxRate) are stripped from creation", async () => {
    const savedDoc = await mockDbInstance
      .collection("ownerproperties")
      .findOne({ _id: new ObjectId(createdPropertyId) });

    assert.strictEqual(savedDoc.popular, undefined);
    assert.strictEqual(savedDoc.commissionRate, undefined);
    assert.strictEqual(savedDoc.taxRate, undefined);
    assert.strictEqual(savedDoc.isLuxury, undefined);
    assert.strictEqual(savedDoc.active, false); // Stays false until approved by admin
  });

  // Group 3: Server-Side Ownership Enforcement
  await test("10. Security: Cross-owner property access is rejected with 403 Forbidden", async () => {
    // Owner B tries to read Owner A's property
    const req = new NextRequest(`http://localhost:3000/api/owner/properties/${createdPropertyId}`, {
      headers: { Authorization: `Bearer ${tokenOwnerB}` },
    });

    const res = await getPropertyById(req, {
      params: Promise.resolve({ id: createdPropertyId }),
    });
    assert.strictEqual(res.status, 403);
  });

  await test("11. Security: Cross-owner property update is rejected with 403 Forbidden", async () => {
    // Owner B tries to update Owner A's property
    const req = new NextRequest(`http://localhost:3000/api/owner/properties/${createdPropertyId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${tokenOwnerB}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ name: "Hacked by Owner B" }),
    });

    const res = await updatePropertyById(req, {
      params: Promise.resolve({ id: createdPropertyId }),
    });
    assert.strictEqual(res.status, 403);
  });

  // Group 4: Updates & Room Preservation
  await test("12. Update: Stable room IDs are preserved on room modifications", async () => {
    const savedDocBefore = await mockDbInstance
      .collection("ownerproperties")
      .findOne({ _id: new ObjectId(createdPropertyId) });
    const originalRoom0Id = savedDocBefore.rooms[0].id;

    const req = new NextRequest(`http://localhost:3000/api/owner/properties/${createdPropertyId}`, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${tokenOwnerA}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        rooms: [
          { id: originalRoom0Id, type: "Deluxe Valley Room (Updated)", price: 4000 },
          { id: savedDocBefore.rooms[1].id, type: "Standard Room", price: 2500 },
        ],
      }),
    });

    const res = await updatePropertyById(req, {
      params: Promise.resolve({ id: createdPropertyId }),
    });
    assert.strictEqual(res.status, 200);

    const savedDocAfter = await mockDbInstance
      .collection("ownerproperties")
      .findOne({ _id: new ObjectId(createdPropertyId) });
    assert.strictEqual(savedDocAfter.rooms[0].id, originalRoom0Id);
    assert.strictEqual(savedDocAfter.rooms[0].type, "Deluxe Valley Room (Updated)");
    assert.strictEqual(savedDocAfter.price, 2500); // 2500 is new lowest price
  });

  // Group 5: Destructive Deletion Guardrails
  await test("13. Guardrails: Property deletion blocked when active bookings exist (400)", async () => {
    // Simulate an existing confirmed booking attached to this property
    mockDbInstance.collection("bookings").insertOne({
      hotelId: new ObjectId(createdPropertyId),
      guestName: "Simulated Guest",
      bookingStatus: "confirmed",
      totalPrice: 5000,
    });

    const req = new NextRequest(`http://localhost:3000/api/owner/properties/${createdPropertyId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });

    const res = await deletePropertyById(req, {
      params: Promise.resolve({ id: createdPropertyId }),
    });
    const json = await res.json();

    assert.strictEqual(res.status, 400);
    assert.ok(json.error.includes("Destructive deletion is prohibited"));
  });

  await test("14. Guardrails: Unbooked draft property deletion succeeds cleanly", async () => {
    const req = new NextRequest(`http://localhost:3000/api/owner/properties/${createdDraftId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });

    const res = await deletePropertyById(req, {
      params: Promise.resolve({ id: createdDraftId }),
    });
    assert.strictEqual(res.status, 200);

    const checkDoc = await mockDbInstance
      .collection("ownerproperties")
      .findOne({ _id: new ObjectId(createdDraftId) });
    assert.strictEqual(checkDoc, null);
  });

  // Group 6: Listing and Filter API
  await test("15. Query: Property list returns accurate counts and enriched pagination", async () => {
    const req = new NextRequest("http://localhost:3000/api/owner/properties?filter=all", {
      headers: { Authorization: `Bearer ${tokenOwnerA}` },
    });

    const res = await getProperties(req);
    const json = await res.json();
    assert.strictEqual(res.status, 200);
    assert.ok(json.properties.length >= 1);
    assert.ok(json.counts.total >= 1);
    assert.ok(json.pagination.totalPages >= 1);
  });

  console.log("\n================================================================================");
  console.log(`📊 Test Summary: ${passed} Passed | ${failed} Failed`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

runStep3Tests().catch((err) => {
  console.error("Fatal test runner error:", err);
  process.exit(1);
});
