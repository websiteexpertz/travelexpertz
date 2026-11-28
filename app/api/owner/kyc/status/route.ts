import { NextRequest, NextResponse } from "next/server";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import { getOwnerKycStatus } from "@/lib/services/kyc/verification";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const statusData = await getOwnerKycStatus(owner.canonicalOwnerIds);

    return NextResponse.json(statusData, { status: 200 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : "Failed to fetch KYC status";
    console.error("Error fetching KYC status:", error);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
