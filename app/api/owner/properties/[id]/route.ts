import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  emitPropertySubmitted,
  emitPropertyUpdated,
  emitRoomAdded,
  emitRoomPriceUpdated,
  emitRoomRemoved,
} from "@/lib/owner-notifications/integrations";

export const dynamic = "force-dynamic";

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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid property ID" }, { status: 400 });
    }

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

    const property = await collection.findOne({ _id: new ObjectId(id) });
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Ownership check using canonical owner IDs
    const isOwner = owner.canonicalOwnerIds.some(
      (cid) => property.ownerId && String(cid) === String(property.ownerId)
    );

    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this property" },
        { status: 403 }
      );
    }

    return NextResponse.json({
      success: true,
      property: {
        ...property,
        _id: property._id.toString(),
        referenceId: `YE-PROP-${property._id.toString().slice(-6).toUpperCase()}`,
      },
    });
  } catch (error: any) {
    console.error("[Owner Property GET by ID] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch property details" },
      { status: 500 }
    );
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid property ID" }, { status: 400 });
    }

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

    const existingProperty = await collection.findOne({ _id: new ObjectId(id) });
    if (!existingProperty) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Server-side ownership verification
    const isOwner = owner.canonicalOwnerIds.some(
      (cid) => existingProperty.ownerId && String(cid) === String(existingProperty.ownerId)
    );

    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this property" },
        { status: 403 }
      );
    }

    const body = await req.json();

    // Strip administrative fields
    const sanitized: Record<string, any> = { ...body };
    PROTECTED_ADMIN_FIELDS.forEach((f) => {
      delete sanitized[f];
    });
    delete sanitized._id;
    delete sanitized.ownerId; // Never overwrite ownership
    // Cancellation policy is centralized and managed by Super Admin only.
    delete sanitized.cancellationPolicy;
    if (sanitized.policies && typeof sanitized.policies === "object") {
      delete sanitized.policies.cancellation;
    }

    const isDraft = sanitized.status === "draft";
    const isSubmitting = sanitized.status === "pending" || sanitized.submitForApproval === true;

    let targetStatus = existingProperty.status;
    if (isDraft) {
      targetStatus = "draft";
    } else if (isSubmitting || existingProperty.status === "rejected") {
      targetStatus = "pending";
    }

    // Preserve existing room IDs and validate rooms
    const existingRooms = Array.isArray(existingProperty.rooms) ? existingProperty.rooms : [];
    const updatedRooms = (Array.isArray(sanitized.rooms) ? sanitized.rooms : existingRooms).map(
      (r: any, idx: number) => {
        // If room matches existing ID or index, retain stable identifier
        const matched = existingRooms.find((er: any) => er.id && String(er.id) === String(r.id));
        const stableId = matched?.id || r.id || `${Date.now()}-${idx}`;

        const rawPrice = r.price !== undefined ? r.price : (r.prices !== undefined ? r.prices : (r.pricePerNight !== undefined ? r.pricePerNight : 0));
        const parsedPrice = Number(rawPrice) || 0;

        return {
          ...r,
          id: String(stableId),
          price: parsedPrice,
          prices: parsedPrice, // dual-field compatibility for legacy consumers
          originalPrice: r.originalPrice ? Number(r.originalPrice) : undefined,
          maxGuests: Number(r.maxGuests) || 2,
          availability: Math.max(Number(r.availability) || 1, 0),
          amenities: Array.isArray(r.amenities) ? r.amenities.filter(Boolean) : [],
          images: Array.isArray(r.images) ? r.images.filter(Boolean) : [],
          cancellationPolicy: undefined,
        };
      }
    );

    // Compute derived starting price
    let calculatedStartingPrice = Number(sanitized.price) || Number(existingProperty.price) || 0;
    if (updatedRooms.length > 0) {
      const roomPrices = updatedRooms
        .map((r: any) => r.price)
        .filter((pr: number) => pr > 0);
      if (roomPrices.length > 0) {
        calculatedStartingPrice = Math.min(...roomPrices);
      }
    }

    const updateDoc: any = {
      ...sanitized,
      rooms: updatedRooms,
      price: calculatedStartingPrice,
      status: targetStatus,
      updatedAt: new Date(),
    };

    if (targetStatus === "pending" && existingProperty.status !== "pending") {
      updateDoc.submittedAt = new Date();
    }

    // If an approved property is edited, maintain approved status unless structural re-review requested
    if (existingProperty.status === "approved" && !isDraft && !isSubmitting) {
      updateDoc.status = "approved";
    }

    const updatedResult = await collection.findOneAndUpdate(
      { _id: new ObjectId(id) },
      { $set: updateDoc },
      { returnDocument: "after" }
    );

    // mongodb driver v7 returns the document directly; older versions wrap it
    // in { value }. Support both shapes.
    const updatedProperty =
      (updatedResult as { value?: unknown } | null)?.value ?? updatedResult;

    // Announce the owner-initiated update (fire-safe, never blocks the flow).
    try {
      const trackedFields = Object.keys(sanitized).filter(
        (key) =>
          key !== "status" &&
          key !== "submitForApproval" &&
          key !== "rooms"
      );
      const changedFields = trackedFields.filter((key) => {
        const before = (existingProperty as Record<string, unknown>)[key];
        const after = sanitized[key];
        return JSON.stringify(before) !== JSON.stringify(after);
      });
      if (changedFields.length > 0 || updateDoc.rooms) {
        await emitPropertyUpdated({
          ownerId: owner.id,
          propertyId: id,
          propertyName:
            ((updatedProperty as { name?: string } | null)?.name as string) ||
            (existingProperty.name as string) ||
            undefined,
          changedFields:
            changedFields.length > 0 ? changedFields : ["room configuration"],
        });
      }

      // Resubmitting an existing property for approval is a distinct event.
      if (targetStatus === "pending" && existingProperty.status !== "pending") {
        await emitPropertySubmitted({
          ownerId: owner.id,
          propertyId: id,
          propertyName:
            ((updatedProperty as { name?: string } | null)?.name as string) ||
            (existingProperty.name as string) ||
            undefined,
        });
      }
    } catch (notifyError) {
      console.error(
        "[Owner Property PUT] Notification dispatch failed:",
        notifyError
      );
    }

    // Diff room configuration and emit granular room notifications.
    try {
      const roomKey = (r: any) => String(r?.id ?? r?.name ?? r?.type ?? "");
      const roomLabel = (r: any) =>
        String(r?.name ?? r?.type ?? r?.roomType ?? r?.id ?? "Room");
      const beforeByKey = new Map(
        existingRooms.map((r: any) => [roomKey(r), r])
      );
      const afterByKey = new Map(
        updatedRooms.map((r: any) => [roomKey(r), r])
      );
      const propertyName =
        ((updatedProperty as { name?: string } | null)?.name as string) ||
        (existingProperty.name as string) ||
        undefined;

      for (const [key, room] of afterByKey) {
        const before = beforeByKey.get(key);
        const base = {
          ownerId: owner.id,
          propertyId: id,
          propertyName,
          roomName: roomLabel(room),
          roomType: (room?.type ?? room?.roomType) as string | undefined,
          price: Number(room?.price) || undefined,
        };
        if (!before) {
          await emitRoomAdded(base);
        } else if (Number(before?.price) !== Number(room?.price)) {
          await emitRoomPriceUpdated({
            ...base,
            previousPrice: Number(before?.price) || undefined,
          });
        }
      }
      for (const [key, room] of beforeByKey) {
        if (!afterByKey.has(key)) {
          await emitRoomRemoved({
            ownerId: owner.id,
            propertyId: id,
            propertyName,
            roomName: roomLabel(room),
            roomType: (room?.type ?? room?.roomType) as string | undefined,
            price: Number(room?.price) || undefined,
          });
        }
      }
    } catch (roomNotifyError) {
      console.error(
        "[Owner Property PUT] Room notification dispatch failed:",
        roomNotifyError
      );
    }

    return NextResponse.json({
      success: true,
      message: "Property updated successfully",
      property: updatedProperty ?? null,
    });
  } catch (error: any) {
    console.error("[Owner Property PUT] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update property" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid property ID" }, { status: 400 });
    }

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
    const bookingsCol = db.collection("bookings");

    const property = await collection.findOne({ _id: new ObjectId(id) });
    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Ownership check
    const isOwner = owner.canonicalOwnerIds.some(
      (cid) => property.ownerId && String(cid) === String(property.ownerId)
    );

    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this property" },
        { status: 403 }
      );
    }

    // Guardrail: Check for existing bookings
    const propertyObjectId = new ObjectId(id);
    const existingBookingsCount = await bookingsCol.countDocuments({
      $or: [
        { hotelId: propertyObjectId },
        { homestayId: propertyObjectId },
        { propertyId: propertyObjectId },
      ],
    });

    if (existingBookingsCount > 0) {
      return NextResponse.json(
        {
          error:
            "Destructive deletion is prohibited because this property has active or historical booking records. You may deactivate the property instead.",
        },
        { status: 400 }
      );
    }

    await collection.deleteOne({ _id: propertyObjectId });

    return NextResponse.json({
      success: true,
      message: "Property deleted successfully",
    });
  } catch (error: any) {
    console.error("[Owner Property DELETE] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete property" },
      { status: 500 }
    );
  }
}
