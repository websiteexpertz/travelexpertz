import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { emitPropertySubmitted } from "@/lib/owner-notifications/integrations";

export const dynamic = "force-dynamic";

// List of fields strictly controlled by Super Admin that owners cannot alter
const PROTECTED_ADMIN_FIELDS = [
  "popular",
  "isLuxury",
  "isTeVerified",
  "isDeal",
  "isHandpicked",
  "dealDescription",
  "taxRate",
  "commissionRate",
  "approvalNotes",
  "approvedAt",
];

export async function GET(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const db = await getDb();
    const collection = db.collection("ownerproperties");

    const searchParams = req.nextUrl.searchParams;
    const filter = (searchParams.get("filter") || "all").toLowerCase();
    const typeFilter = (searchParams.get("type") || "all").toLowerCase();
    const search = (searchParams.get("search") || "").trim();
    const sortParam = (searchParams.get("sort") || "newest").toLowerCase();
    const page = Math.max(parseInt(searchParams.get("page") || "1", 10), 1);
    const limit = Math.max(parseInt(searchParams.get("limit") || "12", 10), 1);

    const canonicalIds = owner.canonicalOwnerIds;

    // Base query: properties belonging to this authenticated owner
    const query: Record<string, unknown> = {
      ownerId: { $in: canonicalIds },
    };

    // Status filter
    if (filter !== "all") {
      query.status = filter;
    }

    // Type filter
    if (typeFilter !== "all") {
      query.$or = [
        { type: { $regex: new RegExp(`^${typeFilter}$`, "i") } },
        { propertyType: { $regex: new RegExp(`^${typeFilter}$`, "i") } },
      ];
    }

    // Search by name or reference ID
    if (search) {
      const searchOr: Record<string, unknown>[] = [
        { name: { $regex: search, $options: "i" } },
        { city: { $regex: search, $options: "i" } },
      ];
      if (ObjectId.isValid(search)) {
        searchOr.push({ _id: new ObjectId(search) });
      }
      if (query.$or) {
        query.$and = [{ $or: query.$or }, { $or: searchOr }];
        delete query.$or;
      } else {
        query.$or = searchOr;
      }
    }

    // Sort options
    let sortObj: Record<string, 1 | -1> = { createdAt: -1 };
    if (sortParam === "oldest") {
      sortObj = { createdAt: 1 };
    } else if (sortParam === "updated") {
      sortObj = { updatedAt: -1, createdAt: -1 };
    }

    // Aggregated counts for summary tabs
    const allOwnerProps = await collection
      .find({ ownerId: { $in: canonicalIds } })
      .project({ _id: 1, status: 1 })
      .toArray();

    const counts = {
      total: allOwnerProps.length,
      approved: 0,
      pending: 0,
      rejected: 0,
      draft: 0,
    };

    allOwnerProps.forEach((p) => {
      const s = (p.status || "pending").toLowerCase();
      if (s === "approved") counts.approved++;
      else if (s === "rejected") counts.rejected++;
      else if (s === "draft") counts.draft++;
      else counts.pending++;
    });

    // Total matching records for pagination
    const totalMatching = await collection.countDocuments(query);
    const totalPages = Math.ceil(totalMatching / limit) || 1;
    const skip = (page - 1) * limit;

    const properties = await collection
      .find(query)
      .sort(sortObj)
      .skip(skip)
      .limit(limit)
      .toArray();

    const enrichedProperties = properties.map((p) => {
      const rooms = Array.isArray(p.rooms) ? p.rooms : [];
      let startingPrice = Number(p.price || 0);
      if (rooms.length > 0) {
        const validRoomPrices = rooms
          .map((r: { price?: number }) => Number(r.price))
          .filter((pr: number) => !isNaN(pr) && pr > 0);
        if (validRoomPrices.length > 0) {
          startingPrice = Math.min(...validRoomPrices);
        }
      }

      return {
        _id: p._id.toString(),
        referenceId: `YE-PROP-${p._id.toString().slice(-6).toUpperCase()}`,
        name: p.name || p.title || "Unnamed Property",
        type: (p.type || p.propertyType || "hotel").toLowerCase(),
        propertyType: p.propertyType || p.type || "Hotel",
        city: p.city || "",
        state: p.state || "",
        location: p.location || `${p.city || ""}, ${p.state || ""}`.trim(),
        price: startingPrice,
        image: p.image || p.images?.[0] || "",
        imagesCount: Array.isArray(p.images) ? p.images.length : (p.image ? 1 : 0),
        roomsCount: rooms.length,
        status: (p.status || "pending").toLowerCase(),
        active: Boolean(p.active ?? (p.status === "approved")),
        rejectionReason: p.rejectionReason || "",
        submittedAt: p.submittedAt || p.createdAt,
        updatedAt: p.updatedAt || p.createdAt,
        createdAt: p.createdAt,
      };
    });

    return NextResponse.json({
      properties: enrichedProperties,
      counts,
      pagination: {
        page,
        limit,
        total: totalMatching,
        totalPages,
      },
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to fetch properties";
    console.error("[Owner Properties API GET] Error:", error);
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}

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

    // Sanitize and strip admin protected fields
    const sanitized: Record<string, unknown> = { ...body };
    PROTECTED_ADMIN_FIELDS.forEach((f) => {
      delete sanitized[f];
    });
    // Cancellation policy is centralized and managed by Super Admin only.
    // Strip any owner-supplied cancellation policy to prevent overrides.
    delete sanitized.cancellationPolicy;
    if (sanitized.policies && typeof sanitized.policies === "object") {
      delete (sanitized.policies as Record<string, unknown>).cancellation;
    }

    // Check draft status
    const isDraft = sanitized.status === "draft" || sanitized.isDraft === true;
    const targetStatus = isDraft ? "draft" : "pending";

    // Validate required fields for non-draft submissions
    if (!isDraft) {
      if (!sanitized.name || typeof sanitized.name !== "string" || sanitized.name.trim().length < 3) {
        return NextResponse.json(
          { error: "Property name is required (minimum 3 characters)" },
          { status: 400 }
        );
      }
      if (!sanitized.description || typeof sanitized.description !== "string" || sanitized.description.trim().length < 20) {
        return NextResponse.json(
          { error: "Property description is required (minimum 20 characters)" },
          { status: 400 }
        );
      }
      if (!sanitized.city || !sanitized.state) {
        return NextResponse.json(
          { error: "City and State location details are required" },
          { status: 400 }
        );
      }
      if (!sanitized.address) {
        return NextResponse.json(
          { error: "Complete property street address is required" },
          { status: 400 }
        );
      }
      if (!sanitized.image && (!Array.isArray(sanitized.images) || sanitized.images.length === 0)) {
        return NextResponse.json(
          { error: "Cover image and property gallery photos are required" },
          { status: 400 }
        );
      }
      if (!Array.isArray(sanitized.rooms) || sanitized.rooms.length === 0) {
        return NextResponse.json(
          { error: "At least one room configuration is required" },
          { status: 400 }
        );
      }
      if (!sanitized.hostName || !sanitized.hostPhone) {
        return NextResponse.json(
          { error: "Host contact name and phone number are required" },
          { status: 400 }
        );
      }
    }

    // Normalizing rooms: ensure stable ID, positive prices, valid maxGuests
    const normalizedRooms = (Array.isArray(sanitized.rooms) ? sanitized.rooms : []).map(
      (r: Record<string, unknown>, idx: number) => {
        const rawPrice = r.price !== undefined ? r.price : (r.prices !== undefined ? r.prices : (r.pricePerNight !== undefined ? r.pricePerNight : 0));
        const parsedPrice = Number(rawPrice) || 0;
        return {
          id: r.id ? String(r.id) : `${Date.now()}-${idx}`,
          type: String(r.type || "Standard Room"),
          price: parsedPrice,
          prices: parsedPrice, // dual-field compatibility for legacy consumers
          originalPrice: r.originalPrice ? Number(r.originalPrice) : undefined,
          maxGuests: Number(r.maxGuests) || 2,
          bedType: String(r.bedType || "Double Bed"),
          size: Number(r.size) || 0,
          availability: Math.max(Number(r.availability) || 1, 0),
          mealPlan: String(r.mealPlan || "None"),
          roomView: String(r.roomView || ""),
          amenities: Array.isArray(r.amenities) ? r.amenities.filter(Boolean).map(String) : [],
          images: Array.isArray(r.images) ? r.images.filter(Boolean).map(String) : [],
        };
      }
    );

    // Compute starting price
    let calculatedStartingPrice = Number(sanitized.price) || 0;
    if (normalizedRooms.length > 0) {
      const roomPrices = normalizedRooms
        .map((r) => r.price)
        .filter((pr: number) => pr > 0);
      if (roomPrices.length > 0) {
        calculatedStartingPrice = Math.min(...roomPrices);
      }
    }

    const normalizedCategory = String(sanitized.type || sanitized.propertyType || "hotel").toLowerCase();

    const newPropertyDoc = {
      ...sanitized,
      ownerId: new ObjectId(owner.id),
      ownerEmail: owner.email,
      ownerName: owner.ownerName,
      type: normalizedCategory,
      propertyType: sanitized.propertyType || normalizedCategory,
      rooms: normalizedRooms,
      price: calculatedStartingPrice,
      status: targetStatus,
      active: false, // Remains inactive until approved by admin
      submittedAt: targetStatus === "pending" ? new Date() : undefined,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const db = await getDb();
    const collection = db.collection("ownerproperties");
    const result = await collection.insertOne(newPropertyDoc);

    // Notify the owner only when the property is actually submitted for review
    // (drafts are not a business notification event).
    if (targetStatus === "pending") {
      try {
        await emitPropertySubmitted({
          ownerId: owner.id,
          propertyId: result.insertedId.toString(),
          propertyName:
            typeof sanitized.name === "string" ? sanitized.name : undefined,
        });
      } catch (notifyError) {
        console.error(
          "[Owner Properties API POST] Notification dispatch failed:",
          notifyError
        );
      }
    }

    return NextResponse.json(
      {
        success: true,
        message:
          targetStatus === "draft"
            ? "Property saved as draft"
            : "Property submitted for administrative approval",
        propertyId: result.insertedId.toString(),
        status: targetStatus,
      },
      { status: 201 }
    );
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to create property";
    console.error("[Owner Properties API POST] Error:", error);
    return NextResponse.json(
      { error: errorMsg },
      { status: 500 }
    );
  }
}
