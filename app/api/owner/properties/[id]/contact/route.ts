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
        propertyName: property.propertyName || property.name || "Property",
        collection: collName,
        contactPerson: {
          name: property.contactPerson?.name || property.hostName || "",
          designation: property.contactPerson?.designation || property.hostDesignation || "Property Manager",
          phone: property.contactPerson?.phone || property.hostPhone || "",
          secondaryPhone: property.contactPerson?.secondaryPhone || property.hostSecondaryPhone || "",
          email: property.contactPerson?.email || property.hostEmail || "",
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error fetching property contact person:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch property contact" },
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

    // Ownership check
    const isOwner = property.ownerId && canonicalIds.some((cid) => String(cid) === String(property.ownerId));
    if (!isOwner) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to edit this property contact" },
        { status: 403 }
      );
    }

    // Validation
    const name = String(body.name || body.hostName || "").trim().replace(/\s+/g, " ");
    const phone = String(body.phone || body.hostPhone || "").trim();
    const designation = String(body.designation || body.hostDesignation || "Property Manager").trim();
    const secondaryPhone = String(body.secondaryPhone || body.hostSecondaryPhone || "").trim();
    const email = String(body.email || body.hostEmail || "").trim().toLowerCase();

    if (!name || name.length < 2) {
      return NextResponse.json(
        { error: "Contact person name is required (minimum 2 characters)." },
        { status: 400 }
      );
    }
    if (!phone || phone.replace(/\D/g, "").length < 10) {
      return NextResponse.json(
        { error: "Valid contact phone number with at least 10 digits is required." },
        { status: 400 }
      );
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Invalid contact email address format." },
        { status: 400 }
      );
    }

    const contactPersonObj = {
      name,
      designation: designation || "Property Manager",
      phone,
      secondaryPhone,
      email,
      updatedAt: new Date(),
    };

    // Update both contactPerson subdocument and legacy host fields
    await collection.updateOne(
      { _id: propId },
      {
        $set: {
          contactPerson: contactPersonObj,
          hostName: name,
          hostPhone: phone,
          hostEmail: email,
          hostDesignation: designation,
          hostSecondaryPhone: secondaryPhone,
          updatedAt: new Date(),
        },
      }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Property contact person updated successfully.",
        contactPerson: contactPersonObj,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error updating property contact person:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update property contact" },
      { status: 500 }
    );
  }
}
