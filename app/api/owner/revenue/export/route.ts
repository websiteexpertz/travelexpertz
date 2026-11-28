import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { calculateBookingFinancials } from "@/lib/services/financial-calculator";

export const dynamic = "force-dynamic";

function sanitizeCsvField(field: unknown): string {
  if (field === null || field === undefined) return '""';
  let str = String(field).replace(/"/g, '""');
  // Prevent CSV formula injection in spreadsheet applications (=, +, -, @)
  if (/^[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  return `"${str}"`;
}

/**
 * GET /api/owner/revenue/export
 * Exports an authoritative CSV financial statement for the authenticated owner.
 */
export async function GET(request: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(request);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const db = await getDb();
    const bookingsCol = db.collection("bookings");
    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");

    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    const [ownerProps, ownedHotels, ownedHomestays] = await Promise.all([
      ownerPropertiesCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
      hotelsCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
      homestaysCol
        .find({
          $or: [
            { ownerId: { $in: canonicalOwnerIds } },
            { ownerId: { $in: canonicalOwnerIdStrings } },
          ],
        })
        .project({ _id: 1, name: 1 })
        .toArray(),
    ]);

    const propertyMap = new Map<string, string>();
    const propertyIdSet = new Set<string>();

    const mapProp = (doc: { _id?: ObjectId | string | unknown; name?: string; propertyName?: string; hotelName?: string; title?: string }) => {
      const idStr = String(doc._id);
      propertyIdSet.add(idStr);
      propertyMap.set(idStr, doc.name || doc.propertyName || doc.hotelName || doc.title || "Property");
    };

    ownerProps.forEach(mapProp);
    ownedHotels.forEach(mapProp);
    ownedHomestays.forEach(mapProp);

    const propertyObjectIds = Array.from(propertyIdSet)
      .filter((id) => ObjectId.isValid(id))
      .map((id) => new ObjectId(id));
    const propertyIdStrings = Array.from(propertyIdSet);

    const ownerCriteria: Array<Record<string, unknown>> = [
      { ownerId: { $in: canonicalOwnerIds } },
      { ownerId: { $in: canonicalOwnerIdStrings } },
    ];

    if (propertyObjectIds.length > 0) {
      ownerCriteria.push({ propertyId: { $in: propertyObjectIds } });
      ownerCriteria.push({ propertyId: { $in: propertyIdStrings } });
      ownerCriteria.push({ hotelId: { $in: propertyObjectIds } });
      ownerCriteria.push({ homestayId: { $in: propertyObjectIds } });
      ownerCriteria.push({ hotelId: { $in: propertyIdStrings } });
      ownerCriteria.push({ homestayId: { $in: propertyIdStrings } });
    }

    const { searchParams } = new URL(request.url);
    const propertyIdParam = (searchParams.get("propertyId") || "all").trim();

    const queryConditions: Array<Record<string, unknown>> = [{ $or: ownerCriteria }];

    if (propertyIdParam !== "all") {
      const propCondition = ObjectId.isValid(propertyIdParam)
        ? {
            $or: [
              { propertyId: new ObjectId(propertyIdParam) },
              { propertyId: propertyIdParam },
              { hotelId: new ObjectId(propertyIdParam) },
              { homestayId: new ObjectId(propertyIdParam) },
              { hotelId: propertyIdParam },
              { homestayId: propertyIdParam },
            ],
          }
        : {
            $or: [
              { propertyId: propertyIdParam },
              { hotelId: propertyIdParam },
              { homestayId: propertyIdParam },
            ],
          };
      queryConditions.push(propCondition);
    }

    const finalQuery = queryConditions.length > 1 ? { $and: queryConditions } : queryConditions[0];

    const bookings = await bookingsCol
      .find(finalQuery)
      .sort({ createdAt: -1 })
      .toArray();

    // Generate CSV Content
    const headers = [
      "Booking Reference",
      "Property Name",
      "Guest Name",
      "Booking Date",
      "Check-In Date",
      "Check-Out Date",
      "Gross Booking Value (INR)",
      "Online Received (INR)",
      "Property Received (INR)",
      "Refunds (INR)",
      "Net Received (INR)",
      "Outstanding Balance (INR)",
      "Platform Fee (INR)",
      "Net Owner Earnings (INR)",
      "Payment Option",
      "Payment Status",
      "Booking Status",
    ];

    const rows = bookings.map((b) => {
      const fin = calculateBookingFinancials(b);
      const propId = String(b.hotelId || b.homestayId || b.propertyId || "");
      const propertyName = propertyMap.get(propId) || b.propertyName || "Property";

      return [
        sanitizeCsvField(fin.bookingReference),
        sanitizeCsvField(propertyName),
        sanitizeCsvField(b.guestName || "Guest"),
        sanitizeCsvField(b.createdAt ? new Date(b.createdAt).toISOString().split("T")[0] : ""),
        sanitizeCsvField(b.checkin ? new Date(b.checkin).toISOString().split("T")[0] : ""),
        sanitizeCsvField(b.checkout ? new Date(b.checkout).toISOString().split("T")[0] : ""),
        sanitizeCsvField(fin.grossBookingValue),
        sanitizeCsvField(fin.onlineReceived),
        sanitizeCsvField(fin.propertyReceived),
        sanitizeCsvField(fin.refundedAmount),
        sanitizeCsvField(fin.netTotalReceived),
        sanitizeCsvField(fin.outstandingBalance),
        sanitizeCsvField(fin.platformCommission),
        sanitizeCsvField(fin.netOwnerEarnings),
        sanitizeCsvField(fin.paymentOption),
        sanitizeCsvField(fin.paymentStatus),
        sanitizeCsvField(b.bookingStatus || "pending"),
      ].join(",");
    });

    const csvOutput = [
      `"Yatra Expertz — Property Owner Financial Statement"`,
      `"Owner: ${owner.ownerName} (${owner.email})"`,
      `"Generated At: ${new Date().toISOString()}"`,
      "",
      headers.join(","),
      ...rows,
    ].join("\r\n");

    return new NextResponse(csvOutput, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="yatra_revenue_statement_${Date.now()}.csv"`,
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Revenue Export API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to export statement";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
