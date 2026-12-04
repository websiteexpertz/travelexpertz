import { NextRequest, NextResponse } from "next/server";
import { markGuestCheckOut, resolveLifecycleAuthUser } from "@/lib/services/stay-lifecycle";
import {
  emitBookingCompletedFromDoc,
  fetchBookingDoc,
} from "@/lib/owner-notifications/integrations";
import { emitTravellerCheckoutConsolidatedFromDoc } from "@/lib/traveller-notifications/integrations";

export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Booking ID is required" }, { status: 400 });
    }

    const authUser = resolveLifecycleAuthUser(request);
    if (!authUser) {
      return NextResponse.json(
        { error: "Authentication required to mark guest checkout" },
        { status: 401 }
      );
    }

    const result = await markGuestCheckOut(id, authUser.id, {
      authUser,
    });

    if (!result.success) {
      const status = result.errorCode === "FORBIDDEN" ? 403 : 400;
      return NextResponse.json(
        { error: result.error, code: result.errorCode },
        { status }
      );
    }

    if (!result.alreadyCheckedOut) {
      try {
        const booking = await fetchBookingDoc(id);
        if (booking) {
          await emitBookingCompletedFromDoc({
            ...booking,
            bookingStatus: "completed",
          });
        }
      } catch (ownerNotifyErr) {
        console.error("[CheckOut API] Owner notification emit failed:", ownerNotifyErr);
      }
      try {
        const booking = await fetchBookingDoc(id);
        if (booking) {
          // §4 — checkout and stay completion occur together here, so emit a
          // single consolidated Checkout Thank You email (TRAVELLER_STAY_COMPLETED
          // is recorded as covered, not sent again).
          await emitTravellerCheckoutConsolidatedFromDoc(
            { ...booking, bookingStatus: "completed" },
            { checkout: true, stayCompleted: true }
          );
        }
      } catch (travellerNotifyErr) {
        console.error("[CheckOut API] Traveller notification emit failed:", travellerNotifyErr);
      }
    }

    return NextResponse.json({
      success: true,
      stayStatus: "CHECKED_OUT",
      actualCheckOutAt: result.actualCheckOutAt,
      outstandingBalance: result.outstandingBalance,
      alreadyCheckedOut: result.alreadyCheckedOut,
    });
  } catch (error: any) {
    console.error("[CheckOut API] Unexpected error:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to mark checkout" },
      { status: 500 }
    );
  }
}
