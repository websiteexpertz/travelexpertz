import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";
import { ObjectId } from "mongodb";

/**
 * GET /api/user/bookings?status=upcoming|completed|cancelled
 * Get user bookings filtered by status
 */
export async function GET(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    
    if (!user) {
      return NextResponse.json(
        { error: "Not authenticated" },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");

    const db = await getDb();
    const bookingsCollection = db.collection("bookings");

    const query: any = { userId: new ObjectId(user.userId) };

    // Handle status filter
    if (status === "upcoming") {
      query.bookingStatus = "confirmed";
      query.$or = [
        { checkIn: { $gte: new Date() } },
        { checkin: { $gte: new Date() } }
      ];
    } else if (status === "completed") {
      query.bookingStatus = "completed";
    } else if (status === "cancelled") {
      query.bookingStatus = "cancelled";
    }
    // If no status, return all bookings for the user

    const bookings = await bookingsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .toArray();

    // Transform bookings to match frontend expectations
    const transformedBookings = bookings.map((booking: any) => ({
      _id: booking._id,
      bookingId: booking.bookingReference || booking._id,
      propertyId:
        booking.propertyId?.toString() ||
        booking.hotelId?.toString() ||
        booking.homestayId?.toString() ||
        "",
      propertyName: booking.propertyName || "Property",
      propertyType: booking.propertyType || "Homestay",
      city: booking.city || "City",
      checkIn: booking.checkIn || booking.checkin,
      checkOut: booking.checkOut || booking.checkout,
      guests: booking.guests || 1,
      rooms: booking.rooms || 1,
      roomType: booking.roomType || booking.room_name || "",
      totalAmount: booking.totalAmount ?? booking.totalPrice ?? 0,
      bookingStatus: booking.bookingStatus,
      paymentStatus: booking.paymentStatus,
      createdAt: booking.createdAt,
    }));

    // Enrich with property images for dashboard cards.
    const propIds = transformedBookings
      .map((b: any) => b.propertyId)
      .filter((id: string) => id && ObjectId.isValid(id));
    const imageMap = new Map<string, string>();
    if (propIds.length) {
      const oids = propIds.map((id: string) => new ObjectId(id));
      const [hotels, homestays] = await Promise.all([
        db.collection("hotels").find({ _id: { $in: oids } }).project({ images: 1 }).toArray(),
        db.collection("homestays").find({ _id: { $in: oids } }).project({ images: 1 }).toArray(),
      ]);
      for (const doc of [...hotels, ...homestays] as any[]) {
        const imgs = doc.images;
        const first = Array.isArray(imgs) ? imgs[0] : null;
        const url = typeof first === "string" ? first : first?.url;
        if (url) imageMap.set(doc._id.toString(), url);
      }
    }
    const enriched = transformedBookings.map((b: any) => ({
      ...b,
      propertyImage: imageMap.get(b.propertyId) || "",
    }));

    return NextResponse.json({
      bookings: enriched,
      count: enriched.length,
    });
  } catch (error) {
    console.error("Get bookings error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
