import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import jwt from "jsonwebtoken";
import { getDb } from "@/lib/db";
import { verifyAccessToken } from "@/lib/jwt";

export const dynamic = "force-dynamic";

function getToken(request: NextRequest): string {
  return (
    request.cookies.get("accessToken")?.value ||
    request.cookies.get("ownerToken")?.value ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "") ||
    ""
  );
}

export async function GET(request: NextRequest) {
  const token = getToken(request);
  if (!token) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }

  const travelerPayload = verifyAccessToken(token);
  if (travelerPayload?.userId && ObjectId.isValid(travelerPayload.userId)) {
    try {
      const db = await getDb();
      const user = await db.collection("users").findOne({
        _id: new ObjectId(travelerPayload.userId),
        isActive: { $ne: false },
      });
      if (user) {
        const profile = await db.collection("user_profiles").findOne({
          userId: new ObjectId(travelerPayload.userId),
        });
        const userName =
          profile?.name ||
          user.name ||
          user.fullName ||
          user.firstName ||
          user.email ||
          "User";
        return NextResponse.json({
          authenticated: true,
          role: user.role === "owner" ? "owner" : "traveler",
          userId: travelerPayload.userId,
          userName,
          email: user.email || "",
        });
      }
    } catch (error) {
      console.error("Traveler session lookup failed:", error);
    }
  }

  let ownerDecoded: any = null;
  try {
    ownerDecoded = jwt.verify(token, process.env.JWT_SECRET || "your-secret-key");
  } catch {
    ownerDecoded = null;
  }

  if (ownerDecoded?.userId || ownerDecoded?.email) {
    try {
      const db = await getDb();
      const userId = ownerDecoded.userId || ownerDecoded.id;
      const email = String(ownerDecoded.email || "").toLowerCase();
      let owner: any = null;

      if (userId && ObjectId.isValid(userId)) {
        owner = await db.collection("propertyowners").findOne({ _id: new ObjectId(userId) });
      }
      if (!owner && email) {
        owner = await db.collection("propertyowners").findOne({ email });
      }
      if (!owner && userId && ObjectId.isValid(userId)) {
        owner = await db
          .collection("users")
          .findOne({ _id: new ObjectId(userId), role: { $in: ["owner", "property_owner"] } });
      }
      if (!owner && email) {
        owner = await db
          .collection("users")
          .findOne({ email, role: { $in: ["owner", "property_owner"] } });
      }

      if (owner) {
        const isActive =
          owner.active !== false &&
          owner.status !== "inactive" &&
          owner.status !== "suspended";
        if (isActive) {
          const userName = owner.ownerName || owner.name || owner.businessName || owner.email || "Owner";
          return NextResponse.json({
            authenticated: true,
            role: "owner",
            userId: String(owner._id),
            userName,
            email: owner.email || "",
          });
        }
      }
    } catch (error) {
      console.error("Owner session lookup failed:", error);
    }
  }

  return NextResponse.json({ authenticated: false }, { status: 401 });
}
