import { NextRequest } from "next/server";
import { ObjectId } from "mongodb";
import jwt from "jsonwebtoken";
import { getDb } from "./db";

export interface ReconciledOwner {
  id: string;
  canonicalOwnerIds: ObjectId[];
  email: string;
  ownerName: string;
  businessName: string;
  businessType: string;
  phone: string;
  profileImage?: string;
  role: string;
  verified: boolean;
  active: boolean;
}

export interface VerifyOwnerResult {
  success: boolean;
  error?: string;
  status?: number;
  owner?: ReconciledOwner;
}

export function extractTokenFromRequest(req: NextRequest): string | null {
  const authHeader = req.headers.get("authorization");
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.substring(7).trim();
  }
  const cookieToken = req.cookies.get("accessToken")?.value || req.cookies.get("ownerToken")?.value;
  return cookieToken || null;
}

export async function verifyAndReconcileOwner(req: NextRequest): Promise<VerifyOwnerResult> {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return { success: false, error: "Authentication token missing", status: 401 };
  }

  let decoded: any;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET || "your-secret-key");
  } catch (err) {
    return { success: false, error: "Invalid or expired token", status: 401 };
  }

  const userId = decoded.userId || decoded.id || decoded.sub;
  const email = (decoded.email || "").toLowerCase();

  const db = await getDb();
  const propertyOwnersCol = db.collection("propertyowners");
  const usersCol = db.collection("users");

  const canonicalOwnerIds: ObjectId[] = [];
  let matchedOwnerDoc: any = null;

  // 1. Try finding in propertyowners by ObjectId
  if (userId && ObjectId.isValid(userId)) {
    matchedOwnerDoc = await propertyOwnersCol.findOne({ _id: new ObjectId(userId) });
    if (matchedOwnerDoc) {
      canonicalOwnerIds.push(matchedOwnerDoc._id);
    }
  }

  // 2. Try finding in propertyowners by email if not found
  if (!matchedOwnerDoc && email) {
    matchedOwnerDoc = await propertyOwnersCol.findOne({ email });
    if (matchedOwnerDoc && !canonicalOwnerIds.some((id) => String(id) === String(matchedOwnerDoc._id))) {
      canonicalOwnerIds.push(matchedOwnerDoc._id);
    }
  }

  // 3. Check users collection to reconcile (accounts created via admin or user signup)
  let userRecord: any = null;
  if (userId && ObjectId.isValid(userId)) {
    userRecord = await usersCol.findOne({
      _id: new ObjectId(userId),
      role: { $in: ["owner", "property_owner", "manager", "admin"] },
    });
  }

  if (!userRecord && email) {
    userRecord = await usersCol.findOne({
      email,
      role: { $in: ["owner", "property_owner", "manager", "admin"] },
    });
  }

  if (userRecord && !canonicalOwnerIds.some((id) => String(id) === String(userRecord._id))) {
    canonicalOwnerIds.push(userRecord._id);
  }

  // If user record found but no propertyowner doc, also see if propertyowners has matching email
  if (userRecord && !matchedOwnerDoc && email) {
    matchedOwnerDoc = await propertyOwnersCol.findOne({ email });
    if (matchedOwnerDoc && !canonicalOwnerIds.some((id) => String(id) === String(matchedOwnerDoc._id))) {
      canonicalOwnerIds.push(matchedOwnerDoc._id);
    }
  }

  // If neither found, unauthorized
  if (!matchedOwnerDoc && !userRecord) {
    return { success: false, error: "Owner profile not found", status: 404 };
  }

  const primaryDoc = matchedOwnerDoc || userRecord;

  // Check active status
  const isActive =
    primaryDoc.active !== false &&
    primaryDoc.status !== "inactive" &&
    primaryDoc.status !== "suspended";

  if (!isActive) {
    return { success: false, error: "Owner account is deactivated", status: 403 };
  }

  const ownerName =
    primaryDoc.ownerName ||
    primaryDoc.name ||
    primaryDoc.fullName ||
    decoded.ownerName ||
    decoded.name ||
    email.split("@")[0] ||
    "Property Owner";

  const businessName =
    primaryDoc.businessName ||
    primaryDoc.propertyName ||
    primaryDoc.hotelName ||
    `${ownerName}'s Properties`;

  const businessType = primaryDoc.businessType || "hotel";
  const phone = primaryDoc.phone || primaryDoc.mobile || "";
  const profileImage = primaryDoc.profileImage || primaryDoc.avatar || primaryDoc.image || "";
  const verified = Boolean(primaryDoc.verified ?? primaryDoc.isVerified ?? false);

  const reconciled: ReconciledOwner = {
    id: primaryDoc._id.toString(),
    canonicalOwnerIds,
    email: primaryDoc.email || email,
    ownerName,
    businessName,
    businessType,
    phone,
    profileImage,
    role: primaryDoc.role || decoded.role || "owner",
    verified,
    active: true,
  };

  return { success: true, owner: reconciled };
}
