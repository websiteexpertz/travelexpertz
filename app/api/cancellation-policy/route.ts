import { NextResponse } from "next/server";
import { getPublishedCancellationPolicy } from "@/lib/services/cancellation-policy";

export const dynamic = "force-dynamic";

// Public endpoint: returns the currently published centralized cancellation
// policy so property pages, the booking review, and policy cards can display a
// single authoritative policy. No booking or payment is created here.
export async function GET() {
  try {
    const policy = await getPublishedCancellationPolicy();
    if (!policy) {
      return NextResponse.json(
        { error: "Cancellation policy is not available." },
        { status: 503 },
      );
    }
    return NextResponse.json({
      _id: policy._id?.toString(),
      policyType: policy.policyType,
      title: policy.title,
      version: policy.version,
      cancellationThresholdHours: policy.cancellationThresholdHours,
      cancellationRules: policy.cancellationRules,
      conditions: policy.conditions,
      effectiveFrom: policy.effectiveFrom,
      updatedAt: policy.updatedAt,
      updatedBy: policy.updatedBy,
    });
  } catch (error) {
    console.error("Error fetching cancellation policy:", error);
    return NextResponse.json(
      { error: "Failed to fetch the cancellation policy." },
      { status: 500 },
    );
  }
}
