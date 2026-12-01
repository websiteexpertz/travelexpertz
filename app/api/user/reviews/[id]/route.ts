import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const resolved = await Promise.resolve(context.params);
    const id = resolved.id;
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid review id" }, { status: 400 });
    }

    const db = await getDb();
    const review = await db.collection("reviews").findOne({ _id: new ObjectId(id) });
    if (!review) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }
    const ownerMatch =
      String(review.userId || "") === String(user.userId) ||
      (review.userId instanceof ObjectId && review.userId.equals(new ObjectId(user.userId)));
    if (!ownerMatch) {
      return NextResponse.json({ error: "You can only manage your own reviews" }, { status: 403 });
    }
    if (review.deletedByUser) {
      return NextResponse.json({ error: "This review has been deleted" }, { status: 409 });
    }

    const body = await request.json();
    const update: Record<string, unknown> = { updatedAt: new Date() };
    if (body.rating !== undefined) {
      const rating = Number(body.rating);
      if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
        return NextResponse.json({ error: "Rating must be between 1 and 5" }, { status: 400 });
      }
      update.rating = rating;
      update.overallRating = rating;
    }
    if (body.title !== undefined) update.reviewTitle = String(body.title).slice(0, 140);
    if (body.text !== undefined) {
      const text = String(body.text).trim();
      if (text.length < 10) {
        return NextResponse.json({ error: "Review text must be at least 10 characters" }, { status: 400 });
      }
      update.reviewText = text.slice(0, 3000);
    }
    // Edited reviews re-enter moderation.
    update.moderationStatus = "PENDING";
    update.active = false;

    await db.collection("reviews").updateOne({ _id: new ObjectId(id) }, { $set: update });
    return NextResponse.json({ success: true, message: "Review updated and sent for moderation" });
  } catch (error) {
    console.error("Update user review error:", error);
    return NextResponse.json({ error: "Failed to update review" }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const resolved = await Promise.resolve(context.params);
    const id = resolved.id;
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }
    if (!id || !ObjectId.isValid(id)) {
      return NextResponse.json({ error: "Invalid review id" }, { status: 400 });
    }

    const db = await getDb();
    const review = await db.collection("reviews").findOne({ _id: new ObjectId(id) });
    if (!review) {
      return NextResponse.json({ error: "Review not found" }, { status: 404 });
    }
    const ownerMatch =
      String(review.userId || "") === String(user.userId) ||
      (review.userId instanceof ObjectId && review.userId.equals(new ObjectId(user.userId)));
    if (!ownerMatch) {
      return NextResponse.json({ error: "You can only manage your own reviews" }, { status: 403 });
    }

    await db.collection("reviews").updateOne(
      { _id: new ObjectId(id) },
      {
        $set: {
          active: false,
          deletedByUser: true,
          moderationStatus: "DELETED_BY_USER",
          deletedAt: new Date(),
          updatedAt: new Date(),
        },
      }
    );
    return NextResponse.json({ success: true, message: "Review deleted" });
  } catch (error) {
    console.error("Delete user review error:", error);
    return NextResponse.json({ error: "Failed to delete review" }, { status: 500 });
  }
}
