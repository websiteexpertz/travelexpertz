import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";

/**
 * GET /api/owner/settlements
 * Returns the immutable owner settlement ledger and settlement transfer history.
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
    const settlementsCol = db.collection("owner_settlements");

    const canonicalOwnerIds = owner.canonicalOwnerIds;
    const canonicalOwnerIdStrings = canonicalOwnerIds.map((cid) => String(cid));

    const { searchParams } = new URL(request.url);
    const status = (searchParams.get("status") || "all").trim();
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get("limit") || "10", 10)));
    const skip = (page - 1) * limit;

    const query: Record<string, unknown> = {
      $or: [
        { ownerId: { $in: canonicalOwnerIds } },
        { ownerId: { $in: canonicalOwnerIdStrings } },
      ],
    };

    if (status !== "all") {
      query.settlementStatus = status.toUpperCase();
    }

    const [total, rawSettlements] = await Promise.all([
      settlementsCol.countDocuments(query),
      settlementsCol
        .find(query)
        .sort({ settledAt: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .toArray(),
    ]);

    // Mask transfer reference for security (e.g. UTR-***1234)
    const settlements = rawSettlements.map((s) => {
      let maskedTransferRef = "N/A";
      const rawRef = s.transferReference || s.utrReference;
      if (rawRef) {
        const tr = String(rawRef);
        maskedTransferRef = tr.length > 6 ? `${tr.slice(0, 3)}***${tr.slice(-4)}` : tr;
      }

      return {
        _id: String(s._id),
        id: String(s._id),
        settlementReference: s.settlementReference || `SET-${String(s._id).slice(-8).toUpperCase()}`,
        periodStart: s.periodStart,
        periodEnd: s.periodEnd,
        grossEligibleAmount: Number(s.grossEligibleAmount ?? s.eligibleGrossAmount ?? 0),
        eligibleGrossAmount: Number(s.eligibleGrossAmount ?? s.grossEligibleAmount ?? 0),
        platformCommission: Number(s.platformCommission ?? s.platformCommissionDeductions ?? 0),
        platformCommissionDeductions: Number(s.platformCommissionDeductions ?? s.platformCommission ?? 0),
        refundDeduction: Number(s.refundDeduction || 0),
        otherDeductions: Number(s.otherDeductions || 0),
        netSettlementAmount: Number(s.netSettlementAmount || 0),
        settlementStatus: (s.settlementStatus || s.status || "PENDING").toUpperCase(),
        status: (s.status || s.settlementStatus || "PENDING").toUpperCase(),
        transferReference: maskedTransferRef,
        utrReference: maskedTransferRef,
        settledAt: s.settledAt || s.settlementDate || null,
        settlementDate: s.settlementDate || s.settledAt || null,
        allocationsCount: Array.isArray(s.bookingAllocations) ? s.bookingAllocations.length : 0,
        bookingCount: s.bookingCount || (Array.isArray(s.bookingAllocations) ? s.bookingAllocations.length : 0),
        remarks: s.remarks || null,
        createdAt: s.createdAt,
      };
    });

    return NextResponse.json({
      success: true,
      settlements,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit) || 1,
      },
    });
  } catch (error: unknown) {
    console.error("[Owner Settlements API] Error:", error);
    const msg = error instanceof Error ? error.message : "Failed to load settlements";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
