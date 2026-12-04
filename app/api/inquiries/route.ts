import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { ObjectId } from "mongodb";
import { emitBookingInquiry } from "@/lib/owner-notifications/integrations";
import { emitTravellerPropertyEnquiryReceived } from "@/lib/traveller-notifications/integrations";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      propertyId,
      propertyName,
      name,
      email,
      phone,
      checkInDate,
      checkOutDate,
      guestCount,
      message,
    } = body;

    if (!name || !email) {
      return NextResponse.json(
        { success: false, message: "Name and email are required" },
        { status: 400 }
      );
    }

    const db = await getDb();
    const inquiriesCollection = db.collection("property_inquiries");

    let propObjectId = null;
    if (propertyId && ObjectId.isValid(propertyId)) {
      propObjectId = new ObjectId(propertyId);
    }

    // Try finding property owner if exists
    let ownerId = null;
    if (propObjectId) {
      const homestay = await db.collection("homestays").findOne({ _id: propObjectId });
      const ownerProp = await db.collection("ownerproperties").findOne({ _id: propObjectId });
      ownerId = homestay?.ownerId || ownerProp?.ownerId || null;
    }

    const record = {
      propertyId: propObjectId || propertyId,
      propertyName: propertyName || "Homestay",
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone ? phone.trim() : "",
      checkInDate: checkInDate || null,
      checkOutDate: checkOutDate || null,
      guestCount: Number(guestCount || 1),
      message: message ? message.trim() : "",
      ownerId: ownerId ? new ObjectId(ownerId) : null,
      status: "pending",
      createdAt: new Date(),
    };

    const result = await inquiriesCollection.insertOne(record);

    if (ownerId) {
      try {
        await emitBookingInquiry({
          ownerId: String(ownerId),
          inquiryId: String(result.insertedId),
          propertyId: propertyId ? String(propertyId) : null,
          propertyName: record.propertyName,
          guestName: record.name,
          notes: record.message || undefined,
        });
      } catch (notifyErr) {
        console.error("Owner inquiry notification emit failed:", notifyErr);
      }
    }

    try {
      await emitTravellerPropertyEnquiryReceived({
        travellerEmail: record.email,
        enquiryId: String(result.insertedId),
        enquiryReference: String(result.insertedId),
        propertyName: record.propertyName,
        checkin: record.checkInDate,
        checkout: record.checkOutDate,
        guestsCount: record.guestCount,
        requirements: record.message || undefined,
      });
    } catch (travellerNotifyErr) {
      console.error("Traveller enquiry notification emit failed:", travellerNotifyErr);
    }

    return NextResponse.json({
      success: true,
      message: "Inquiry submitted successfully",
      inquiryId: result.insertedId,
    });
  } catch (error: any) {
    console.error("Error creating property inquiry:", error);
    return NextResponse.json(
      { success: false, message: "Failed to submit inquiry", error: error?.message },
      { status: 500 }
    );
  }
}
