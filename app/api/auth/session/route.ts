import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import jwt from "jsonwebtoken";
import { getDb } from "@/lib/db";
import { verifyAccessToken, verifyRefreshToken, generateAccessToken } from "@/lib/jwt";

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

  if (token) {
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

      // Owner accounts stored in propertyowners may authenticate with
      // traveler-format access tokens (e.g. via /api/user/login role=owner).
      const propertyOwner = await db
        .collection("propertyowners")
        .findOne({ _id: new ObjectId(travelerPayload.userId) });
      if (
        propertyOwner &&
        propertyOwner.active !== false &&
        propertyOwner.status !== "inactive" &&
        propertyOwner.status !== "suspended"
      ) {
        return NextResponse.json({
          authenticated: true,
          role: "owner",
          userId: String(propertyOwner._id),
          userName:
            propertyOwner.ownerName ||
            propertyOwner.name ||
            propertyOwner.businessName ||
            propertyOwner.email ||
            "Owner",
          email: propertyOwner.email || "",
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
  }

  // Access tokens are short-lived (15 minutes for travellers). When the access
  // token is missing or expired, fall back to the refresh token cookie, verify
  // it against the stored token, and issue a fresh access token cookie so a
  // valid session is not mistaken for a logged-out user.
  const refreshToken = request.cookies.get("refreshToken")?.value || "";
  if (refreshToken) {
    const cookieOptions = {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict" as const,
      path: "/",
    };

    // Traveller refresh token (JWT_REFRESH_SECRET, persisted in refresh_tokens).
    const travelerRefresh = verifyRefreshToken(refreshToken);
    if (travelerRefresh?.userId && ObjectId.isValid(travelerRefresh.userId)) {
      try {
        const db = await getDb();
        const storedToken = await db.collection("refresh_tokens").findOne({
          token: refreshToken,
          expiresAt: { $gt: new Date() },
        });
        if (storedToken) {
          const user = await db.collection("users").findOne({
            _id: new ObjectId(travelerRefresh.userId),
            isActive: { $ne: false },
            status: { $nin: ["inactive", "suspended"] },
          });
          if (user) {
            const profile = await db.collection("user_profiles").findOne({
              userId: new ObjectId(travelerRefresh.userId),
            });
            const userName =
              profile?.name ||
              user.name ||
              user.fullName ||
              user.firstName ||
              user.email ||
              "User";
            const accessToken = generateAccessToken({
              userId: String(user._id),
              email: user.email,
              role: user.role === "owner" ? "owner" : user.role || "user",
            });
            const response = NextResponse.json({
              authenticated: true,
              role: user.role === "owner" ? "owner" : "traveler",
              userId: String(user._id),
              userName,
              email: user.email || "",
            });
            response.cookies.set("accessToken", accessToken, {
              ...cookieOptions,
              maxAge: 15 * 60,
            });
            return response;
          }
        }
      } catch (error) {
        console.error("Traveler session refresh failed:", error);
      }
    }

    // Owner refresh token (signed with JWT_SECRET by /api/owner/auth/login).
    try {
      const ownerRefresh = jwt.verify(
        refreshToken,
        process.env.JWT_SECRET || "your-secret-key",
      ) as any;
      const ownerId = ownerRefresh?.userId || ownerRefresh?.id;
      const email = String(ownerRefresh?.email || "").toLowerCase();
      if (ownerId || email) {
        const db = await getDb();
        let owner: any = null;
        if (ownerId && ObjectId.isValid(ownerId)) {
          owner = await db
            .collection("propertyowners")
            .findOne({ _id: new ObjectId(ownerId) });
        }
        if (!owner && email) {
          owner = await db.collection("propertyowners").findOne({ email });
        }
        if (!owner && ownerId && ObjectId.isValid(ownerId)) {
          owner = await db.collection("users").findOne({
            _id: new ObjectId(ownerId),
            role: { $in: ["owner", "property_owner"] },
          });
        }
        if (!owner && email) {
          owner = await db.collection("users").findOne({
            email,
            role: { $in: ["owner", "property_owner"] },
          });
        }
        if (
          owner &&
          owner.active !== false &&
          owner.status !== "inactive" &&
          owner.status !== "suspended"
        ) {
          const accessToken = jwt.sign(
            {
              userId: String(owner._id),
              email: owner.email,
              role: "owner",
            },
            process.env.JWT_SECRET || "your-secret-key",
            { expiresIn: "30d" },
          );
          const response = NextResponse.json({
            authenticated: true,
            role: "owner",
            userId: String(owner._id),
            userName:
              owner.ownerName || owner.name || owner.businessName || owner.email || "Owner",
            email: owner.email || "",
          });
          response.cookies.set("accessToken", accessToken, {
            ...cookieOptions,
            maxAge: 30 * 24 * 60 * 60,
          });
          return response;
        }
      }
    } catch {
      // Not a valid owner refresh token.
    }
  }

  return NextResponse.json({ authenticated: false }, { status: 401 });
}
