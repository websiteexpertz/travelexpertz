import { NextRequest } from "next/server";
import { GET as getHandler, PATCH as patchHandler } from "@/app/api/owner/properties/[id]/address/route";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return getHandler(req, ctx);
}

export async function PATCH(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  return patchHandler(req, ctx);
}
