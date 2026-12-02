/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { requireAdmin } from "@/lib/admin-auth";
import {
  DESTINATION_EXPERIENCES_COLLECTION,
  EXPERIENCE_CATEGORIES,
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

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
    }
    const db = await getDb();
    const doc = await db
      .collection<DestinationExperienceDoc>(DESTINATION_EXPERIENCES_COLLECTION)
      .findOne({ _id: new ObjectId(id) });
    if (!doc) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }
    return NextResponse.json({
      success: true,
      entry: { ...doc, _id: String(doc._id) },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to load entry" },
      { status: 500 },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
    }

    const db = await getDb();
    const existing = await db
      .collection<DestinationExperienceDoc>(DESTINATION_EXPERIENCES_COLLECTION)
      .findOne({ _id: new ObjectId(id) });

    if (!existing) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }

    const body = await req.json();

    // Quick status toggle (publish / unpublish)
    if (body.action === "publish" || body.action === "unpublish") {
      const nextStatus = body.action === "publish" ? "published" : "draft";
      if (nextStatus === "published") {
        if (!existing.coverImage) {
          return NextResponse.json(
            { error: "Cover image is required before publishing." },
            { status: 400 },
          );
        }
        if (!existing.shortDescription || existing.shortDescription.length < 5) {
          return NextResponse.json(
            { error: "Short description is required before publishing." },
            { status: 400 },
          );
        }
      }

      const now = new Date();
      await db.collection(DESTINATION_EXPERIENCES_COLLECTION).updateOne(
        { _id: existing._id },
        {
          $set: {
            status: nextStatus,
            updatedAt: now,
            updatedBy: "admin",
            ...(nextStatus === "published"
              ? { publishedAt: existing.publishedAt || now }
              : {}),
          },
        },
      );
      await revalidateExploreCaches();
      const updated = await db
        .collection(DESTINATION_EXPERIENCES_COLLECTION)
        .findOne({ _id: existing._id });
      return NextResponse.json({
        success: true,
        entry: updated ? { ...updated, _id: String(updated._id) } : null,
      });
    }

    const destCheck = await validateDestinationSelection(db, {
      destinationLevel: body.destinationLevel ?? existing.destinationLevel,
      countryName: body.countryName ?? existing.countryName,
      stateId: body.stateId ?? existing.stateId,
      cityId: body.cityId !== undefined ? body.cityId : existing.cityId,
    });
    if (!destCheck.ok) {
      return NextResponse.json({ error: destCheck.error }, { status: 400 });
    }

    const category = String(body.category ?? existing.category) as ExperienceCategory;
    if (!EXPERIENCE_CATEGORIES.includes(category)) {
      return NextResponse.json({ error: "Invalid category." }, { status: 400 });
    }

    const title = sanitizeText(body.title ?? existing.title, 140);
    if (title.length < 2) {
      return NextResponse.json({ error: "Title is required." }, { status: 400 });
    }

    const nextStatus =
      body.status === "published" || body.status === "draft"
        ? body.status
        : existing.status;

    const coverImage =
      body.coverImage !== undefined
        ? sanitizeSafeUrl(body.coverImage)
        : existing.coverImage;
    const shortDescription =
      body.shortDescription !== undefined
        ? sanitizeText(body.shortDescription, 400)
        : existing.shortDescription;

    if (nextStatus === "published") {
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

    const galleryImages =
      body.galleryImages !== undefined
        ? (Array.isArray(body.galleryImages)
            ? body.galleryImages.map(sanitizeSafeUrl).filter(Boolean).slice(0, 10)
            : [])
        : existing.galleryImages;

    const now = new Date();
    const updateSet = {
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
      detailedDescription:
        body.detailedDescription !== undefined
          ? sanitizeText(body.detailedDescription, 3000)
          : existing.detailedDescription,
      address:
        body.address !== undefined
          ? sanitizeText(body.address, 250)
          : existing.address,
      googleMapsUrl:
        body.googleMapsUrl !== undefined
          ? sanitizeSafeUrl(body.googleMapsUrl)
          : existing.googleMapsUrl,
      categoryDetails:
        body.categoryDetails !== undefined
          ? sanitizeCategoryDetails(category, body.categoryDetails)
          : existing.categoryDetails,
      displayOrder:
        body.displayOrder !== undefined && Number.isFinite(Number(body.displayOrder))
          ? Math.max(1, Math.floor(Number(body.displayOrder)))
          : existing.displayOrder,
      isFeatured:
        body.isFeatured !== undefined
          ? Boolean(body.isFeatured)
          : existing.isFeatured,
      status: nextStatus,
      updatedBy: "admin",
      updatedAt: now,
      publishedAt:
        nextStatus === "published" ? existing.publishedAt || now : existing.publishedAt,
    };

    await db
      .collection(DESTINATION_EXPERIENCES_COLLECTION)
      .updateOne({ _id: existing._id }, { $set: updateSet });

    await revalidateExploreCaches();

    const updated = await db
      .collection(DESTINATION_EXPERIENCES_COLLECTION)
      .findOne({ _id: existing._id });

    return NextResponse.json({
      success: true,
      entry: updated ? { ...updated, _id: String(updated._id) } : null,
    });
  } catch (error: any) {
    console.error("[Admin Destination Experiences PATCH] Error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update entry" },
      { status: 500 },
    );
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authError = requireAdmin(req);
  if (authError) return authError;

  try {
    const { id } = await params;
    if (!ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid entry ID." }, { status: 400 });
    }
    const db = await getDb();
    const res = await db
      .collection(DESTINATION_EXPERIENCES_COLLECTION)
      .deleteOne({ _id: new ObjectId(id) });

    if (res.deletedCount === 0) {
      return NextResponse.json({ error: "Entry not found." }, { status: 404 });
    }

    await revalidateExploreCaches();
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Failed to delete entry" },
      { status: 500 },
    );
  }
}
