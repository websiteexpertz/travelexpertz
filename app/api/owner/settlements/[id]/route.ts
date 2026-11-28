import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/settlements/[id]
 * Returns detailed settlement record including multi-booking allocation breakdowns.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!id) {
      return NextResponse.json({ error: "Settlement ID is required" }, { status: 400 });
    }

    const authResult = await verifyAndReconcileOwner(request);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const db = await getDb();
    const settlementsCol = db.collection("owner_settlements");

    const query = ObjectId.isValid(id)
      ? { $or: [{ _id: new ObjectId(id) }, { settlementReference: id }] }
      : { settlementReference: id };

    const settlement = await settlementsCol.findOne(query);
    if (!settlement) {
      return NextResponse.json({ error: "Settlement record not found" }, { status: 404 });
    }

    // Ownership Verification
    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    const sOwnerStr = String(settlement.ownerId);
    if (!canonicalOwnerIdStrings.includes(sOwnerStr)) {
      return NextResponse.json(
        { error: "Forbidden: You are not authorized to view this settlement record" },
        { status: 403 }
      );
    }

    // Mask transfer reference
    let maskedTransferRef = "N/A";
    const rawRef = settlement.transferReference || settlement.utrReference;
    if (rawRef) {
      const tr = String(rawRef);
      maskedTransferRef = tr.length > 6 ? `${tr.slice(0, 3)}***${tr.slice(-4)}` : tr;
    }

    return NextResponse.json({
      success: true,
      settlement: {
        _id: String(settlement._id),
        id: String(settlement._id),
        settlementReference: settlement.settlementReference,
        periodStart: settlement.periodStart,
        periodEnd: settlement.periodEnd,
        grossEligibleAmount: Number(settlement.grossEligibleAmount ?? settlement.eligibleGrossAmount ?? 0),
        eligibleGrossAmount: Number(settlement.eligibleGrossAmount ?? settlement.grossEligibleAmount ?? 0),
        platformCommission: Number(settlement.platformCommission ?? settlement.platformCommissionDeductions ?? 0),
        platformCommissionDeductions: Number(settlement.platformCommissionDeductions ?? settlement.platformCommission ?? 0),
        refundDeduction: Number(settlement.refundDeduction || 0),
        otherDeductions: Number(settlement.otherDeductions || 0),
        netSettlementAmount: Number(settlement.netSettlementAmount || 0),
        settlementStatus: (settlement.settlementStatus || settlement.status || "PENDING").toUpperCase(),
        status: (settlement.status || settlement.settlementStatus || "PENDING").toUpperCase(),
        transferReference: maskedTransferRef,
        utrReference: maskedTransferRef,
        settledAt: settlement.settledAt || settlement.settlementDate || null,
        settlementDate: settlement.settlementDate || settlement.settledAt || null,
        authorizedBy: settlement.authorizedBy || "System Administrator",
        remarks: settlement.remarks || null,
        bookingAllocations: Array.isArray(settlement.bookingAllocations)
          ? settlement.bookingAllocations.map((a: Record<string, unknown>) => ({
              bookingId: String(a.bookingId),
              bookingReference: String(a.bookingReference || ""),
              propertyName: String(a.propertyName || "Property"),
              checkInDate: String(a.checkInDate || ""),
              checkOutDate: String(a.checkOutDate || ""),
              grossEligibleAmount: Number(a.grossEligibleAmount ?? a.grossBookingAmount ?? 0),
              grossBookingAmount: Number(a.grossBookingAmount ?? a.grossEligibleAmount ?? 0),
              platformCommission: Number(a.platformCommission || 0),
              refundDeduction: Number(a.refundDeduction || 0),
              netSettlementAmount: Number(a.netSettlementAmount ?? a.netOwnerAllocation ?? 0),
              netOwnerAllocation: Number(a.netOwnerAllocation ?? a.netSettlementAmount ?? 0),
              notes: a.notes ? String(a.notes) : undefined,
            }))
          : [],
        createdAt: settlement.createdAt,
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Settlement Detail API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to load settlement details";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
