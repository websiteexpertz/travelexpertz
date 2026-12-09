import { ObjectId } from "mongodb";
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  applyRefreshedToken,
  resolveCabBookingUser,
} from "@/lib/cab-booking-access";
import { loadOwnedCabBooking, serializeCabBooking } from "@/lib/cab-booking-serialize";
import { generateCabInvoicePdf } from "@/lib/services/documents/cab-documents";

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
      NextResponse.json({ error: "Sign in to download this invoice." }, { status: 401 }),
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

    if (booking.paymentStatus !== "paid") {
      return NextResponse.json(
        { error: "An invoice is available only after the booking is paid." },
        { status: 409 },
      );
    }

    const pdf = await generateCabInvoicePdf(serializeCabBooking(booking, cab));
    const invoiceNo = `INV-${String(booking.bookingReference).replace(/[^A-Za-z0-9]/g, "")}`;
    const response = new NextResponse(new Uint8Array(pdf));
    response.headers.set("Content-Type", "application/pdf");
    response.headers.set("Content-Disposition", `attachment; filename="Yatra-Expertz-Invoice-${invoiceNo}.pdf"`);
    response.headers.set("Cache-Control", "no-store");
    return applyRefreshedToken(response, refreshedAccessToken, refreshedTokenMaxAge);
  } catch (error) {
    console.error("Error generating cab booking invoice:", error);
    return NextResponse.json({ error: "Could not generate the invoice." }, { status: 500 });
  }
}
