import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import jwt from "jsonwebtoken";
import { getDb } from "./db";
import { verifyAccessToken, verifyRefreshToken, generateAccessToken } from "./jwt";

export interface CabBookingUser {
  userId: string;
  email: string;
  name: string;
  mobile: string;
  role: string;
}

export interface CabBookingAuthResult {
  user: CabBookingUser | null;
  /** Fresh access token to set as a cookie when the previous one expired. */
  refreshedAccessToken?: string;
  /** Cookie lifetime in seconds for the refreshed token. */
  refreshedTokenMaxAge?: number;
}

const OWNER_JWT_SECRET = process.env.JWT_SECRET || "your-secret-key";
const TRAVELLER_ACCESS_MAX_AGE = 15 * 60;
const OWNER_ACCESS_MAX_AGE = 30 * 24 * 60 * 60;

interface OwnerTokenPayload {
  userId?: string;
  id?: string;
  email?: string;
  role?: string;
}

interface OwnerLike {
  _id: unknown;
  email?: string;
  ownerName?: string;
  name?: string;
  businessName?: string;
  mobile?: string;
  phone?: string;
  active?: boolean;
  status?: string;
}

function isOwnerActive(owner: OwnerLike | null): owner is OwnerLike {
  return Boolean(
    owner &&
      owner.active !== false &&
      owner.status !== "inactive" &&
      owner.status !== "suspended",
  );
}

/**
 * Resolves any authenticated account (traveller or owner) for cab-booking
 * APIs. "Login is login" — an owner session must not be treated as signed
 * out on traveller pages.
 *
 * Traveller tokens: accessToken cookie signed with JWT_ACCESS_SECRET,
 * persisted refresh_tokens collection fallback.
 * Owner tokens: accessToken cookie signed with JWT_SECRET against
 * propertyowners / users(role=owner), refreshToken cookie fallback.
 */
export async function resolveCabBookingUser(
  request: NextRequest,
): Promise<CabBookingAuthResult> {
  const db = await getDb();
  const users = db.collection("users");
  const owners = db.collection("propertyowners");

  const token =
    request.cookies.get("accessToken")?.value ||
    request.cookies.get("ownerToken")?.value ||
    request.headers.get("authorization")?.replace(/^Bearer\s+/i, "");

  // ---- Traveller access token ----
  if (token) {
    const payload = verifyAccessToken(token);
    if (payload?.userId && ObjectId.isValid(payload.userId)) {
      const user = await users.findOne({
        _id: new ObjectId(payload.userId),
        isActive: { $ne: false },
        status: { $nin: ["inactive", "suspended"] },
      });
      if (user) {
        return {
          user: {
            userId: String(user._id),
            email: String(user.email || "").toLowerCase(),
            name: String(user.name || user.fullName || ""),
            mobile: String(user.mobile || ""),
            role: user.role || "user",
          },
        };
      }
    }
  }

  // ---- Owner access token (JWT_SECRET, role "owner") ----
  if (token) {
    let ownerPayload: OwnerTokenPayload | null = null;
    try {
      ownerPayload = jwt.verify(token, OWNER_JWT_SECRET) as OwnerTokenPayload;
    } catch {
      ownerPayload = null;
    }
    if (ownerPayload?.role === "owner" || ownerPayload?.userId) {
      const ownerId = ownerPayload.userId || ownerPayload.id || "";
      const email = String(ownerPayload.email || "").toLowerCase();
      let owner: OwnerLike | null = null;
      if (ownerId && ObjectId.isValid(ownerId)) {
        owner = await owners.findOne({ _id: new ObjectId(ownerId) });
      }
      if (!owner && email) {
        owner = await owners.findOne({ email });
      }
      if (!owner && ownerId && ObjectId.isValid(ownerId)) {
        owner = await users.findOne({
          _id: new ObjectId(ownerId),
          role: { $in: ["owner", "property_owner"] },
        });
      }
      if (!owner && email) {
        owner = await users.findOne({
          email,
          role: { $in: ["owner", "property_owner"] },
        });
      }
      if (isOwnerActive(owner)) {
        return {
          user: {
            userId: String(owner._id),
            email: String(owner.email || "").toLowerCase(),
            name: String(owner.ownerName || owner.name || owner.businessName || ""),
            mobile: String(owner.mobile || owner.phone || ""),
            role: "owner",
          },
        };
      }
    }
  }

  // ---- Traveller refresh token ----
  const refreshToken = request.cookies.get("refreshToken")?.value || "";
  if (refreshToken) {
    const refreshPayload = verifyRefreshToken(refreshToken);
    if (refreshPayload?.userId && ObjectId.isValid(refreshPayload.userId)) {
      const storedToken = await db.collection("refresh_tokens").findOne({
        token: refreshToken,
        expiresAt: { $gt: new Date() },
      });
      if (storedToken) {
        const user = await users.findOne({
          _id: new ObjectId(refreshPayload.userId),
          isActive: { $ne: false },
          status: { $nin: ["inactive", "suspended"] },
        });
        if (user) {
          const accessToken = generateAccessToken({
            userId: String(user._id),
            email: String(user.email || ""),
            role: user.role || "user",
          });
          return {
            user: {
              userId: String(user._id),
              email: String(user.email || "").toLowerCase(),
              name: String(user.name || user.fullName || ""),
              mobile: String(user.mobile || ""),
              role: user.role || "user",
            },
            refreshedAccessToken: accessToken,
            refreshedTokenMaxAge: TRAVELLER_ACCESS_MAX_AGE,
          };
        }
      }
    }

    // ---- Owner refresh token (JWT_SECRET, 60d) ----
    try {
      const ownerRefresh = jwt.verify(refreshToken, OWNER_JWT_SECRET) as OwnerTokenPayload;
      const ownerId = ownerRefresh?.userId || ownerRefresh?.id || "";
      const email = String(ownerRefresh?.email || "").toLowerCase();
      if (ownerId || email) {
        let owner: OwnerLike | null = null;
        if (ownerId && ObjectId.isValid(ownerId)) {
          owner = await owners.findOne({ _id: new ObjectId(ownerId) });
        }
        if (!owner && email) {
          owner = await owners.findOne({ email });
        }
        if (!owner && ownerId && ObjectId.isValid(ownerId)) {
          owner = await users.findOne({
            _id: new ObjectId(ownerId),
            role: { $in: ["owner", "property_owner"] },
          });
        }
        if (!owner && email) {
          owner = await users.findOne({
            email,
            role: { $in: ["owner", "property_owner"] },
          });
        }
        if (isOwnerActive(owner)) {
          const accessToken = jwt.sign(
            {
              userId: String(owner._id),
              email: owner.email,
              role: "owner",
            },
            OWNER_JWT_SECRET,
            { expiresIn: "30d" },
          );
          return {
            user: {
              userId: String(owner._id),
              email: String(owner.email || "").toLowerCase(),
              name: String(owner.ownerName || owner.name || owner.businessName || ""),
              mobile: String(owner.mobile || owner.phone || ""),
              role: "owner",
            },
            refreshedAccessToken: accessToken,
            refreshedTokenMaxAge: OWNER_ACCESS_MAX_AGE,
          };
        }
      }
    } catch {
      // Not a valid owner refresh token.
    }
  }

  return { user: null };
}

export function applyRefreshedToken(
  response: NextResponse,
  refreshedAccessToken?: string,
  maxAgeSeconds: number = TRAVELLER_ACCESS_MAX_AGE,
): NextResponse {
  if (refreshedAccessToken) {
    response.cookies.set("accessToken", refreshedAccessToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "strict",
      maxAge: maxAgeSeconds,
      path: "/",
    });
  }
  return response;
}
