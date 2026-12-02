/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  DESTINATION_EXPERIENCES_COLLECTION,
  EXPERIENCE_CATEGORIES,
  ensureDestinationExperienceIndexes,
  resolvePublicLocationDestination,
  type DestinationExperienceDoc,
  type ExperienceCategory,
} from "@/lib/services/destination-experiences";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const db = await getDb();
    await ensureDestinationExperienceIndexes(db);

    const { searchParams } = new URL(req.url);
    const location = (searchParams.get("location") || "").trim();
    const category = (searchParams.get("category") || "").trim();

    let destinationLevel: "state" | "city" | null = null;
    let stateId = (searchParams.get("stateId") || "").trim();
    let cityId = (searchParams.get("cityId") || "").trim();
    let label = location;

    if (location) {
      const resolved = await resolvePublicLocationDestination(db, location);
      if (resolved) {
        destinationLevel = resolved.destinationLevel;
        stateId = resolved.stateId;
        cityId = resolved.cityId || "";
        label = resolved.label;
      }
    } else if (searchParams.get("destinationLevel") === "city" && stateId && cityId) {
      destinationLevel = "city";
    } else if (searchParams.get("destinationLevel") === "state" && stateId) {
      destinationLevel = "state";
    }

    if (!destinationLevel || !stateId) {
      return NextResponse.json(
        {
          success: true,
          resolved: null,
          entries: [],
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const query: Record<string, any> =
      destinationLevel === "city"
        ? {
          destinationLevel: "city",
          stateId,
          cityId,
          status: "published",
        }
        : {
          destinationLevel: "state",
          stateId,
          cityId: null,
          status: "published",
        };

    if (category && EXPERIENCE_CATEGORIES.includes(category as ExperienceCategory)) {
      query.category = category;
    }

    const docs = await db
      .collection<DestinationExperienceDoc>(DESTINATION_EXPERIENCES_COLLECTION)
      .find(query)
      .sort({ isFeatured: -1, displayOrder: 1, _id: 1 })
      .toArray();

    // Return only public-safe fields
    const entries = docs.map((d) => ({
      _id: String(d._id),
      destinationLevel: d.destinationLevel,
      countryName: d.countryName,
      stateId: d.stateId,
      stateName: d.stateName,
      cityId: d.cityId,
      cityName: d.cityName,
      category: d.category,
      title: d.title,
      slug: d.slug,
      coverImage: d.coverImage,
      galleryImages: d.galleryImages || [],
      shortDescription: d.shortDescription,
      detailedDescription: d.detailedDescription || "",
      address: d.address || "",
      googleMapsUrl: d.googleMapsUrl || "",
      categoryDetails: d.categoryDetails || {},
      displayOrder: d.displayOrder,
      isFeatured: Boolean(d.isFeatured),
    }));

    return NextResponse.json(
      {
        success: true,
        resolved: {
          destinationLevel,
          stateId,
          cityId: cityId || null,
          label,
        },
        entries,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error: any) {
    console.error("[Public Destination Experiences GET] Error:", error);
    return NextResponse.json(
      { error: "Failed to load destination experiences" },
      { status: 500 },
    );
  }
}
