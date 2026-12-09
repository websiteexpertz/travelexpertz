import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  applyRefreshedToken,
  resolveCabBookingUser,
} from "@/lib/cab-booking-access";
import {
  loadOwnedCabBooking,
  serializeCabBooking,
} from "@/lib/cab-booking-serialize";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!id || !ObjectId.isValid(id)) {
    return NextResponse.json({ error: "A valid booking ID is required." }, { status: 400 });
  }

  const { user, refreshedAccessToken, refreshedTokenMaxAge } = await resolveCabBookingUser(request);
  if (!user) {
    return applyRefreshedToken(
      NextResponse.json({ error: "Sign in to view this booking." }, { status: 401 }),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  }

  try {
    const db = await getDb();
    const { booking, cab, error, status } = await loadOwnedCabBooking(db, id, user);
    if (!booking) {
      return NextResponse.json({ error }, { status });
    }

    return applyRefreshedToken(
      NextResponse.json({ booking: serializeCabBooking(booking, cab) }),
      refreshedAccessToken,
      refreshedTokenMaxAge,
    );
  } catch (error) {
    console.error("Error fetching cab booking detail:", error);
    return NextResponse.json({ error: "Could not load this booking." }, { status: 500 });
  }
}
