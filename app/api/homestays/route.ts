import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { attachActiveDealsToProperties } from "@/lib/services/deals";

const MONGODB_DB = process.env.MONGODB_DB || "travelexpertz";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const admin = searchParams.get("admin") === "true";
    const handpicked = searchParams.get("handpicked") === "true";
    const limit = searchParams.get("limit")
      ? parseInt(searchParams.get("limit")!, 10)
      : null;

    const db = await getDb(MONGODB_DB);
    const homestaysCollection = db.collection("homestays");
    const ownerPropertiesCollection = db.collection("ownerproperties");

    // If ID is provided, fetch single homestay (built-in or owner property)
    if (id) {
      const query = admin
        ? { _id: new ObjectId(id) }
        : { _id: new ObjectId(id), active: true };

      // Try built-in collection first
      const homestay = await homestaysCollection.findOne(query);
      if (homestay) {
        const [withDeals] = await attachActiveDealsToProperties(db, [homestay]);
        return NextResponse.json(withDeals);
      }

      // Try owner properties (approved homestays)
      const ownerHomestay = await ownerPropertiesCollection.findOne({
        _id: new ObjectId(id),
        status: "approved",
        $or: [
          { type: "homestay" },
          { type: "Homestay" },
          { propertyType: "homestay" },
          { propertyType: "Homestay" },
        ],
      });

      if (!ownerHomestay) {
        return NextResponse.json({ error: "Homestay not found" }, { status: 404 });
      }

      const mappedOwnerHomestay = {
        ...ownerHomestay,
        name: ownerHomestay.propertyName || ownerHomestay.name,
        location: ownerHomestay.location || ownerHomestay.address || "",
        price:
          ownerHomestay.price ||
          ownerHomestay.rooms?.[0]?.price ||
          0,
        rating: ownerHomestay.rating || 4.5,
        reviews: ownerHomestay.reviews || 0,
        image: ownerHomestay.images?.[0] || ownerHomestay.image || "",
        amenities: Array.isArray(ownerHomestay.amenities)
          ? ownerHomestay.amenities
          : [],
        popular: Boolean(ownerHomestay.popular),
        active: true,
        propertyType:
          ownerHomestay.type || ownerHomestay.propertyType || "homestay",
      };

      const [withDeals] = await attachActiveDealsToProperties(db, [mappedOwnerHomestay]);
      return NextResponse.json(withDeals);
    }

    // Otherwise, fetch all homestays (built-in + approved owner homestays)
    const query: any = admin ? {} : { active: true };
    if (handpicked) query.isHandpicked = true;
    const homestays = await homestaysCollection
      .find(query)
      .sort({ popular: -1, createdAt: -1 })
      .toArray();

    const ownerHomestays = await ownerPropertiesCollection
      .find({
        status: "approved",
        ...(admin ? {} : { active: true }),
        $or: [
          { type: "homestay" },
          { type: "Homestay" },
          { propertyType: "homestay" },
          { propertyType: "Homestay" },
        ],
        ...(handpicked ? { isHandpicked: true } : {}),
      })
      .sort({ createdAt: -1 })
      .toArray();

    const mappedOwnerHomestays = ownerHomestays.map((p) => ({
      ...p,
      source: "owner",
      name: p.propertyName || p.name,
      location: p.location || p.address || "",
      price: p.price || p.rooms?.[0]?.price || 0,
      rating: p.rating || 4.5,
      reviews: p.reviews || 0,
      image: p.images?.[0] || p.image || "",
      amenities: Array.isArray(p.amenities) ? p.amenities : [],
      popular: Boolean(p.popular),
      active: true,
      propertyType: p.type || p.propertyType || "homestay",
      hostName: p.hostName || "",
      hostEmail: p.hostEmail || "",
      hostPhone: p.hostPhone || "",
    }));

    let allHomestays = [...homestays, ...mappedOwnerHomestays];
    if (limit && limit > 0) {
      allHomestays = allHomestays.slice(0, limit);
    }

    const homestaysWithDeals = await attachActiveDealsToProperties(db, allHomestays);

    return NextResponse.json(homestaysWithDeals, {
      headers: {
        "Cache-Control": admin
          ? "no-store"
          : "public, s-maxage=30, stale-while-revalidate=60",
      },
    });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Error fetching homestays:", errorMessage);
    return NextResponse.json(
      { error: "Failed to fetch homestays", details: errorMessage, homestays: [] },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const db = await getDb(MONGODB_DB);
    const homestaysCollection = db.collection("homestays");

    const now = new Date();
    const result = await homestaysCollection.insertOne({
      ...body,
      createdAt: now,
      updatedAt: now,
    });

    return NextResponse.json(
      { _id: result.insertedId, ...body },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to create homestay:", error);
    return NextResponse.json(
      { error: "Failed to create homestay" },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const body = await request.json();
    const { _id, source, ...updateData } = body;

    const homestayId = id || _id;
    if (!homestayId) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    const db = await getDb(MONGODB_DB);
    const homestaysCollection = db.collection("homestays");
    const ownerPropertiesCollection = db.collection("ownerproperties");

    // Determine which collection to update based on source parameter
    const collection = source === "owner" ? ownerPropertiesCollection : homestaysCollection;
    
    let result: any;
    if (source === "owner") {
      result = await collection.updateOne(
        { _id: new ObjectId(homestayId) },
        { $set: { ...updateData, updatedAt: new Date() } }
      );
    } else {
      result = await homestaysCollection.findOneAndUpdate(
        { _id: new ObjectId(homestayId) },
        { $set: { ...updateData, updatedAt: new Date() } },
        { returnDocument: "after" }
      );
    }

    // If not found in intended collection, try the other one
    if (!result && source !== "owner") {
      result = await ownerPropertiesCollection.updateOne(
        { _id: new ObjectId(homestayId) },
        { $set: { ...updateData, updatedAt: new Date() } }
      );
    }

    if (!result || (result.matchedCount !== undefined && result.matchedCount === 0)) {
      return NextResponse.json(
        { error: "Homestay not found" },
        { status: 404 }
      );
    }

    return NextResponse.json({ message: "Homestay updated successfully" });
  } catch (error) {
    console.error("Failed to update homestay:", error);
    return NextResponse.json(
      { error: "Failed to update homestay" },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    const source = searchParams.get("source") || "builtin";

    if (!id) {
      return NextResponse.json({ error: "ID is required" }, { status: 400 });
    }

    const db = await getDb(MONGODB_DB);
    const homestaysCollection = db.collection("homestays");
    const ownerPropertiesCollection = db.collection("ownerproperties");

    // Determine which collection to delete from based on source parameter
    const collection = source === "owner" ? ownerPropertiesCollection : homestaysCollection;

    let result;
    try {
      result = await collection.deleteOne({
        _id: new ObjectId(id),
      });
      
      // If not found in intended collection, try the other one
      if (result.deletedCount === 0 && source !== "owner") {
        result = await ownerPropertiesCollection.deleteOne({
          _id: new ObjectId(id),
        });
      } else if (result.deletedCount === 0 && source === "owner") {
        result = await homestaysCollection.deleteOne({
          _id: new ObjectId(id),
        });
      }
    } catch (err) {
      console.error("ObjectId conversion or delete error:", err);
      return NextResponse.json(
        { error: "Invalid ID format or database error" },
        { status: 400 }
      );
    }

    if (result.deletedCount === 0) {
      console.warn(`Homestay not found with ID: ${id}`);
      return NextResponse.json(
        { error: "Homestay not found" },
        { status: 404 }
      );
    }

    console.log(`Homestay deleted successfully: ${id}`);
    return NextResponse.json({ message: "Homestay deleted successfully" });
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    console.error("Failed to delete homestay:", errorMessage);
    return NextResponse.json(
      { error: "Failed to delete homestay", details: errorMessage },
      { status: 500 }
    );
  }
}
