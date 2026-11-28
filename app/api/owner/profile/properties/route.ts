/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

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
    const canonicalIds = owner.canonicalOwnerIds;

    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");

    const [ownerProps, hotels, homestays] = await Promise.all([
      ownerPropertiesCol
        .find({ ownerId: { $in: canonicalIds } })
        .sort({ createdAt: -1 })
        .toArray(),
      hotelsCol
        .find({ ownerId: { $in: canonicalIds } })
        .sort({ createdAt: -1 })
        .toArray(),
      homestaysCol
        .find({ ownerId: { $in: canonicalIds } })
        .sort({ createdAt: -1 })
        .toArray(),
    ]);

    const formattedList: any[] = [];

    const formatProp = (p: any, collName: "ownerproperties" | "hotels" | "homestays") => {
      return {
        id: p._id.toString(),
        name: p.propertyName || p.name || p.hotelName || p.title || "Unnamed Property",
        propertyType: p.propertyType || p.type || (collName === "homestays" ? "homestay" : "hotel"),
        collection: collName,
        status: p.status || (collName === "hotels" || collName === "homestays" ? "approved" : "pending"),
        image: p.images?.[0] || p.image || "",
        address: {
          address: p.address || "",
          addressLine2: p.addressLine2 || p.area || "",
          landmark: p.landmark || "",
          city: p.city || "",
          state: p.state || "",
          pincode: p.pincode || p.pinCode || p.postalCode || "",
          location: p.location || "",
          mapUrl: p.mapUrl || p.googleMapsUrl || "",
          coordinates: p.coordinates || {
            lat: p.latitude || null,
            lng: p.longitude || null,
          },
        },
        contactPerson: {
          name: p.contactPerson?.name || p.hostName || "",
          designation: p.contactPerson?.designation || p.hostDesignation || "Property Manager",
          phone: p.contactPerson?.phone || p.hostPhone || "",
          secondaryPhone: p.contactPerson?.secondaryPhone || p.hostSecondaryPhone || "",
          email: p.contactPerson?.email || p.hostEmail || "",
        },
      };
    };

    ownerProps.forEach((p) => formattedList.push(formatProp(p, "ownerproperties")));
    hotels.forEach((p) => {
      // Avoid duplicate if already exists with same ID
      if (!formattedList.some((fp) => fp.id === p._id.toString())) {
        formattedList.push(formatProp(p, "hotels"));
      }
    });
    homestays.forEach((p) => {
      if (!formattedList.some((fp) => fp.id === p._id.toString())) {
        formattedList.push(formatProp(p, "homestays"));
      }
    });

    return NextResponse.json(
      {
        success: true,
        properties: formattedList,
        count: formattedList.length,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error fetching owner properties for profile:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch properties" },
      { status: 500 }
    );
  }
}
