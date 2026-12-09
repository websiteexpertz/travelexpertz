import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  applyRefreshedToken,
  resolveCabBookingUser,
} from "@/lib/cab-booking-access";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { user, refreshedAccessToken, refreshedTokenMaxAge } = await resolveCabBookingUser(request);
  if (!user || !ObjectId.isValid(user.userId)) {
    return applyRefreshedToken(
      NextResponse.json({ error: "Sign in to view your cab bookings." }, { status: 401 }),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  }

  try {
    const db = await getDb();
    // Include bookings created while signed in (userId) and guest bookings
    // that carry the same account email.
    const ownershipFilter = {
      $or: [
        { userId: new ObjectId(user.userId) },
        ...(user.email ? [{ email: user.email }] : []),
      ],
    };
    const bookings = await db.collection("cabBookings")
      .find(ownershipFilter)
      .sort({ createdAt: -1 })
      .limit(100)
      .toArray();

    return applyRefreshedToken(
      NextResponse.json(bookings.map((booking) => ({
        _id: booking._id.toString(),
        bookingReference: booking.bookingReference,
        vehicleModel: booking.vehicleModel,
        vehicleCategory: booking.vehicleCategory,
        vehicleFuelType: booking.vehicleFuelType || "",
        vehicleColor: booking.vehicleColor || "",
        pickupLocation: booking.pickupLocation,
        dropoffLocation: booking.dropoffLocation,
        pickupAt: booking.pickupAt,
        returnAt: booking.returnAt,
        tripType: booking.tripType,
        passengers: booking.passengers,
        distanceKm: booking.distanceKm,
        fareBase: booking.fareBase,
        farePerKm: booking.farePerKm,
        driverAllowance: booking.driverAllowance || 0,
        governmentTax: booking.governmentTax,
        governmentTaxPercent: booking.governmentTaxPercent,
        estimatedFare: booking.estimatedFare,
        status: booking.status,
        paymentStatus: booking.paymentStatus || "unpaid",
        createdAt: booking.createdAt,
      }))),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  } catch (error) {
    console.error("Error fetching customer's cab bookings:", error);
    return NextResponse.json({ error: "Could not load your cab bookings." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const { user, refreshedAccessToken, refreshedTokenMaxAge } = await resolveCabBookingUser(request);
  if (!user || !ObjectId.isValid(user.userId)) {
    return applyRefreshedToken(
      NextResponse.json({ error: "Sign in to manage your cab bookings." }, { status: 401 }),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  }

  const id = request.nextUrl.searchParams.get("id");
  if (!id || !ObjectId.isValid(id)) {
    return NextResponse.json({ error: "A valid booking ID is required." }, { status: 400 });
  }

  try {
    const result = await (await getDb()).collection("cabBookings").updateOne(
      {
        _id: new ObjectId(id),
        $or: [
          { userId: new ObjectId(user.userId) },
          ...(user.email ? [{ email: user.email }] : []),
        ],
        status: "pending",
      },
      { $set: { status: "cancelled", updatedAt: new Date() } },
    );

    if (!result.matchedCount) {
      return NextResponse.json(
        { error: "Only your pending cab requests can be cancelled." },
        { status: 409 },
      );
    }

    return applyRefreshedToken(
      NextResponse.json({ success: true }),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  } catch (error) {
    console.error("Error cancelling customer's cab booking:", error);
    return NextResponse.json({ error: "Could not cancel this cab request." }, { status: 500 });
  }
}
