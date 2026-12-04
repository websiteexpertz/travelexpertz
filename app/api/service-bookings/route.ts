import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  emitTravellerBusEnquiryReceived,
  emitTravellerFlightEnquiryReceived,
} from "@/lib/traveller-notifications/integrations";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const serviceType = searchParams.get("serviceType");
    const status = searchParams.get("status");
    const limit = parseInt(searchParams.get("limit") || "100");

    const db = await getDb();
    const bookingsCollection = db.collection("serviceBookings");

    const query: any = {};
    if (serviceType) query.serviceType = serviceType;
    if (status) query.status = status;

    const bookings = await bookingsCollection
      .find(query)
      .sort({ createdAt: -1 })
      .limit(limit)
      .toArray();

    return NextResponse.json(bookings);
  } catch (error) {
    console.error("Error fetching service bookings:", error);
    return NextResponse.json(
      { error: "Failed to fetch bookings" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const service = String(body.serviceType || "");
    const normalized = {
      ...body,
      fullName: String(body.fullName || body.yourFullName || "").trim(),
      email: String(body.email || body.emailAddress || "").trim(),
      mobile: String(body.mobile || body.mobileNumber || "").trim(),
    };

    const supportedServices = [
      "visa",
      "forex",
      "insurance",
      "destination-wedding",
      "flight",
      "bus",
      "FLIGHT",
      "BUS",
    ];
    if (
      !supportedServices.includes(service.toLowerCase()) &&
      !supportedServices.includes(service)
    ) {
      return NextResponse.json(
        { error: `Service '${service}' is not supported.` },
        { status: 400 }
      );
    }

    if (!normalized.fullName || !normalized.mobile || !normalized.email) {
      return NextResponse.json(
        { error: "Missing required enquiry fields: Name, Email, and Mobile are required." },
        { status: 400 }
      );
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized.email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (body.consent !== true && String(body.consent).toLowerCase() !== "true") {
      return NextResponse.json({ error: "Consent is required to submit this enquiry." }, { status: 400 });
    }

    const db = await getDb();
    const bookingsCollection = db.collection("serviceBookings");

    const newBooking = {
      ...normalized,
      status: "pending",
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const result = await bookingsCollection.insertOne(newBooking);

    // Send email notification
    try {
      await fetch(`${request.nextUrl.origin}/api/service-bookings/send-email`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newBooking, _id: result.insertedId }),
      });
    } catch (emailError) {
      console.error("Failed to send email:", emailError);
    }

    // Traveller acknowledgement — only after the enquiry is successfully
    // persisted. Fire-safe: never blocks or fails the enquiry submission.
    // The existing travel-team email above is preserved unchanged.
    try {
      const serviceKey = service.toLowerCase();
      if (serviceKey === "flight" || serviceKey === "bus") {
        const enquiryId = String(result.insertedId);
        if (serviceKey === "flight") {
          const passengerCount =
            Number(body.adults || 0) +
            Number(body.children || 0) +
            Number(body.infants || 0);
          await emitTravellerFlightEnquiryReceived({
            travellerEmail: normalized.email.toLowerCase(),
            enquiryId,
            enquiryReference: enquiryId,
            tripType: body.tripType ? String(body.tripType) : undefined,
            from: body.from ? String(body.from) : undefined,
            to: body.to ? String(body.to) : undefined,
            departureDate: body.departureDate ? String(body.departureDate) : undefined,
            returnDate: body.returnDate ? String(body.returnDate) : null,
            travelClass: body.travelClass ? String(body.travelClass) : undefined,
            passengers: passengerCount || undefined,
            preferredAirline: body.preferredAirline ? String(body.preferredAirline) : undefined,
          });
        } else {
          const passengerCount =
            Number(body.totalPassengers) ||
            Number(body.adults || 0) + Number(body.children || 0);
          await emitTravellerBusEnquiryReceived({
            travellerEmail: normalized.email.toLowerCase(),
            enquiryId,
            enquiryReference: enquiryId,
            origin: body.from ? String(body.from) : undefined,
            destination: body.to ? String(body.to) : undefined,
            travelDate: body.departureDate ? String(body.departureDate) : undefined,
            passengers: passengerCount || undefined,
            busPreference: body.busType
              ? String(body.busType)
              : body.preferredOperator
                ? String(body.preferredOperator)
                : undefined,
            requirements: body.otherInstructions
              ? String(body.otherInstructions)
              : undefined,
          });
        }
      }
    } catch (travellerNotifyErr) {
      console.error("Traveller service enquiry notification emit failed:", travellerNotifyErr);
    }

    return NextResponse.json({
      success: true,
      message: "Booking request submitted successfully! We will contact you soon.",
      bookingId: result.insertedId,
    });
  } catch (error) {
    console.error("Error creating service booking:", error);
    return NextResponse.json(
      { error: "Failed to create booking" },
      { status: 500 }
    );
  }
}
