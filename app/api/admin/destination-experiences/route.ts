/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import {
  DESTINATION_EXPERIENCES_COLLECTION,
  EXPERIENCE_CATEGORIES,
  ensureDestinationExperienceIndexes,
  listDestinationHierarchy,
  revalidateExploreCaches,
  sanitizeCategoryDetails,
  sanitizeSafeUrl,
  sanitizeText,
  slugifyTitle,
  validateDestinationSelection,
  type DestinationExperienceDoc,
  type ExperienceCategory,
} from "@/lib/services/destination-experiences";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const db = await getDb();
    await ensureDestinationExperienceIndexes(db);

    const { searchParams } = new URL(req.url);
    const includeHierarchy = searchParams.get("includeHierarchy") === "1";
    const destinationLevel =
      searchParams.get("destinationLevel") === "city" ? "city" : "state";
    const stateId = (searchParams.get("stateId") || "").trim();
    const cityId = (searchParams.get("cityId") || "").trim();
    const category = (searchParams.get("category") || "things_to_do").trim();
    const statusFilter = (searchParams.get("status") || "all").trim();
    const search = (searchParams.get("search") || "").trim().toLowerCase();

    const hierarchy = includeHierarchy ? await listDestinationHierarchy(db) : null;

    const counts: Record<ExperienceCategory, number> = {
      things_to_do: 0,
      cafes_restaurants: 0,
      attractions: 0,
      shopping: 0,
    };

    let entries: any[] = [];

    const hasValidDest =
      destinationLevel === "state"
        ? Boolean(stateId)
        : Boolean(stateId && cityId);

    if (hasValidDest) {
      const destQuery: Record<string, any> =
        destinationLevel === "state"
          ? { destinationLevel: "state", stateId, cityId: null }
          : { destinationLevel: "city", stateId, cityId };

      const allForDestination = await db
        .collection<DestinationExperienceDoc>(DESTINATION_EXPERIENCES_COLLECTION)
        .find(destQuery)
        .sort({ isFeatured: -1, displayOrder: 1, _id: 1 })
        .toArray();

      for (const doc of allForDestination) {
        if (doc.category in counts) {
          counts[doc.category]++;
        }
      }

      entries = allForDestination
        .filter((doc) => doc.category === category)
        .filter((doc) => statusFilter === "all" || doc.status === statusFilter)
        .filter((doc) => {
          if (!search) return true;
          return (
            doc.title.toLowerCase().includes(search) ||
            doc.shortDescription.toLowerCase().includes(search) ||
            (doc.address || "").toLowerCase().includes(search)
          );
        })
        .map((doc) => ({
          ...doc,
          _id: String(doc._id),
        }));
    }

    return NextResponse.json({
      success: true,
      ...(hierarchy ? { hierarchy } : {}),
      counts,
      entries,
    });
  } catch (error: any) {
    console.error("[Admin Destination Experiences GET] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load destination experiences" },
      { status: 500 },
    );
  }
}

export async function POST(req: NextRequest) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const body = await req.json();
    const db = await getDb();
    await ensureDestinationExperienceIndexes(db);

    const destCheck = await validateDestinationSelection(db, {
      destinationLevel: body.destinationLevel,
      countryName: body.countryName,
      stateId: body.stateId,
      cityId: body.cityId,
    });
    if (!destCheck.ok) {
      return NextResponse.json({ error: destCheck.error }, { status: 400 });
    }

    const category = String(body.category || "") as ExperienceCategory;
    if (!EXPERIENCE_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: "Invalid experience category." }, { status: 400 });
    }

    const title = sanitizeText(body.title, 140);
    if (title.length < 2) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }

    const status = body.status === "published" ? "published" : "draft";
    const coverImage = sanitizeSafeUrl(body.coverImage);
    const shortDescription = sanitizeText(body.shortDescription, 400);
    const detailedDescription = sanitizeText(body.detailedDescription, 3000);

    if (status === "published") {
      if (!coverImage) {
        return NextResponse.json(
          { error: "Cover image is required before publishing." },
          { status: 400 },
        );
      }
      if (shortDescription.length < 5) {
        return NextResponse.json(
          { error: "Short description is required before publishing." },
          { status: 400 },
        );
      }
    }

    const galleryImages = Array.isArray(body.galleryImages)
      ? body.galleryImages.map(sanitizeSafeUrl).filter(Boolean).slice(0, 10)
      : [];

    const displayOrder = Number.isFinite(Number(body.displayOrder))
      ? Math.max(1, Math.floor(Number(body.displayOrder)))
      : 1;

    const now = new Date();
    const doc: Omit<DestinationExperienceDoc, "_id"> = {
      destinationLevel: destCheck.destinationLevel,
      countryName: destCheck.countryName,
      stateId: destCheck.stateId,
      stateName: destCheck.stateName,
      cityId: destCheck.cityId,
      cityName: destCheck.cityName,
      category,
      title,
      slug: slugifyTitle(title),
      coverImage,
      galleryImages,
      shortDescription,
      detailedDescription,
      address: sanitizeText(body.address, 250),
      googleMapsUrl: sanitizeSafeUrl(body.googleMapsUrl),
      categoryDetails: sanitizeCategoryDetails(category, body.categoryDetails),
      displayOrder,
      isFeatured: Boolean(body.isFeatured),
      status,
      createdBy: "admin",
      createdAt: now,
      updatedAt: now,
      publishedAt: status === "published" ? now : null,
    };

    const result = await db
      .collection(DESTINATION_EXPERIENCES_COLLECTION)
      .insertOne(doc);

    if (status === "published") {
      await revalidateExploreCaches();
    }

    return NextResponse.json(
      {
        success: true,
        entry: { ...doc, _id: String(result.insertedId) },
      },
      { status: 201 },
    );
  } catch (error: any) {
    console.error("[Admin Destination Experiences POST] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to create destination experience" },
      { status: 500 },
    );
  }
}
