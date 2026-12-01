import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/user/reviews
 * Returns the authenticated traveller's own reviews plus completed stays that
 * are eligible for a review but have not been reviewed yet.
 */
export async function GET(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const db = await getDb();
    const userIdText = String(user.userId);
    const reviewsCollection = db.collection("reviews");
    const bookingsCollection = db.collection("bookings");

    const myReviews = await reviewsCollection
      .find({
        $or: [{ userId: userIdText }, { userId: new ObjectId(user.userId) }],
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    // Completed stays eligible for review.
    const completedBookings = await bookingsCollection
      .find({
        userId: new ObjectId(user.userId),
        bookingStatus: { $in: ["completed", "confirmed"] },
        reviewEligible: { $ne: false },
      })
      .sort({ checkin: -1, checkIn: -1, createdAt: -1 })
      .limit(50)
      .toArray();

    const now = new Date();
    const pending = [];
    for (const booking of completedBookings) {
      const checkIn = booking.checkin || booking.checkIn;
      const checkInDate = checkIn ? new Date(checkIn) : null;
      const isPast = checkInDate ? checkInDate < now : true;
      const status = booking.bookingStatus;
      if (status !== "completed" && !(status === "confirmed" && isPast)) continue;

      const bookingKeys = [
        booking._id?.toString(),
        booking.bookingReference,
        booking.bookingId,
      ].filter(Boolean).map(String);
      const existing = await reviewsCollection.findOne({
        $or: [
          { bookingId: { $in: bookingKeys } },
          { bookingReference: { $in: bookingKeys } },
        ],
      });
      if (existing) continue;

      pending.push({
        bookingId: booking._id?.toString(),
        bookingReference: booking.bookingReference || booking._id?.toString(),
        propertyId:
          booking.propertyId?.toString() ||
          booking.hotelId?.toString() ||
          booking.homestayId?.toString() ||
          "",
        propertyName: booking.propertyName || "Property",
        propertyType: booking.propertyType || "",
        checkIn,
        checkOut: booking.checkout || booking.checkOut,
        bookingStatus: booking.bookingStatus,
      });
    }

    return NextResponse.json({
      reviews: myReviews.map((r: any) => ({
        _id: r._id,
        propertyId: r.propertyId,
        propertyName: r.propertyName || r.property?.name || "",
        propertyCity: r.propertyCity || "",
        propertyType: r.propertyType || "",
        rating: r.rating ?? r.overallRating ?? null,
        title: r.reviewTitle || r.title || "",
        text: r.reviewText || r.comment || "",
        images: r.reviewImages || r.media || [],
        moderationStatus: r.moderationStatus || (r.active ? "APPROVED" : "PENDING"),
        verifiedStay: Boolean(r.verifiedStay || r.verified),
        createdAt: r.createdAt,
        bookingId: r.bookingId || null,
        deleted: Boolean(r.deletedByUser),
      })),
      pendingReviews: pending,
    });
  } catch (error) {
    console.error("Get user reviews error:", error);
    return NextResponse.json({ error: "Failed to load reviews" }, { status: 500 });
  }
}
