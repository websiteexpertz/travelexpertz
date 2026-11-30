import { NextRequest, NextResponse } from "next/server";
import { resolveAdminAuth } from "@/lib/services/notifications/admin-auth";
import {
  getCancellationPolicyHistory,
  getPublishedCancellationPolicy,
  publishCancellationPolicy,
} from "@/lib/services/cancellation-policy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = resolveAdminAuth(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error || "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const published = await getPublishedCancellationPolicy();
    const history = await getCancellationPolicyHistory();
    return NextResponse.json({
      published,
      history,
    });
  } catch (error) {
    console.error("Error fetching cancellation policy admin:", error);
    return NextResponse.json(
      { error: "Failed to fetch cancellation policy." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  const auth = resolveAdminAuth(request);
  if (!auth.authorized) {
    return NextResponse.json(
      { error: auth.error || "Unauthorized" },
      { status: 401 },
    );
  }

  try {
    const body = await request.json();
    const updated = await publishCancellationPolicy(
      {
        title: body.title,
        cancellationThresholdHours: body.cancellationThresholdHours,
        cancellationRules: body.cancellationRules,
        conditions: body.conditions,
      },
      auth.username || "admin",
    );
    return NextResponse.json({ policy: updated });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Failed to update cancellation policy.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
