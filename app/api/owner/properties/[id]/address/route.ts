/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid property ID format" }, { status: 400 });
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
    const canonicalIds = owner.canonicalOwnerIds;
    const propId = new ObjectId(id);

    // Search across ownerproperties, hotels, homestays
    let property: any = await db.collection("ownerproperties").findOne({ _id: propId });
    let collName = "ownerproperties";

    if (!property) {
      property = await db.collection("hotels").findOne({ _id: propId });
      collName = "hotels";
    }
    if (!property) {
      property = await db.collection("homestays").findOne({ _id: propId });
      collName = "homestays";
    }

    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Authorization check
    const isOwner = property.ownerId && canonicalIds.some((cid) => String(cid) === String(property.ownerId));
    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You do not own this property" },
        { status: 403 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        propertyId: id,
        collection: collName,
        address: {
          address: property.address || "",
          addressLine2: property.addressLine2 || property.area || "",
          landmark: property.landmark || "",
          city: property.city || "",
          state: property.state || "",
          pincode: property.pincode || property.pinCode || property.postalCode || "",
          location: property.location || "",
          mapUrl: property.mapUrl || property.googleMapsUrl || "",
          coordinates: property.coordinates || {
            lat: property.latitude || null,
            lng: property.longitude || null,
          },
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error fetching property address:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch property address" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid property ID format" }, { status: 400 });
    }

    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const body = await req.json();
    const db = await getDb();
    const canonicalIds = owner.canonicalOwnerIds;
    const propId = new ObjectId(id);

    // Search across ownerproperties, hotels, homestays
    let collection = db.collection("ownerproperties");
    let property: any = await collection.findOne({ _id: propId });

    if (!property) {
      collection = db.collection("hotels");
      property = await collection.findOne({ _id: propId });
    }
    if (!property) {
      collection = db.collection("homestays");
      property = await collection.findOne({ _id: propId });
    }

    if (!property) {
      return NextResponse.json({ error: "Property not found" }, { status: 404 });
    }

    // Ownership enforcement
    const isOwner = property.ownerId && canonicalIds.some((cid) => String(cid) === String(property.ownerId));
    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to edit this property address" },
        { status: 403 }
      );
    }

    // Validation
    const address = String(body.address || "").trim();
    const city = String(body.city || "").trim();
    const state = String(body.state || "").trim();
    const landmark = String(body.landmark || "").trim();
    const addressLine2 = String(body.addressLine2 || body.area || "").trim();
    const pincode = String(body.pincode || body.pinCode || "").trim();
    const location = String(body.location || "").trim();
    const mapUrl = String(body.mapUrl || "").trim();

    if (!address || address.length < 5) {
      return NextResponse.json(
        { error: "Complete street address is required (minimum 5 characters)." },
        { status: 400 }
      );
    }
    if (!city || city.length < 2) {
      return NextResponse.json(
        { error: "City is required (minimum 2 characters)." },
        { status: 400 }
      );
    }
    if (!state || state.length < 2) {
      return NextResponse.json(
        { error: "State is required." },
        { status: 400 }
      );
    }
    if (pincode && !/^[1-9][0-9]{5}$/.test(pincode)) {
      return NextResponse.json(
        { error: "PIN code must be a valid 6-digit Indian postal code." },
        { status: 400 }
      );
    }

    const updateSet: Record<string, any> = {
      address,
      city,
      state,
      landmark,
      addressLine2,
      area: addressLine2,
      pincode,
      pinCode: pincode,
      location: location || `${city}, ${state}`,
      mapUrl,
      updatedAt: new Date(),
    };

    if (body.coordinates && typeof body.coordinates === "object") {
      const lat = Number(body.coordinates.lat);
      const lng = Number(body.coordinates.lng);
      if (!isNaN(lat) && !isNaN(lng)) {
        updateSet.coordinates = { lat, lng };
        updateSet.latitude = lat;
        updateSet.longitude = lng;
      }
    }

    await collection.updateOne({ _id: propId }, { $set: updateSet });

    return NextResponse.json(
      {
        success: true,
        message: "Property address updated successfully.",
        address: {
          address,
          addressLine2,
          landmark,
          city,
          state,
          pincode,
          location: updateSet.location,
          mapUrl,
          coordinates: updateSet.coordinates || property.coordinates || null,
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error updating property address:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update property address" },
      { status: 500 }
    );
  }
}
