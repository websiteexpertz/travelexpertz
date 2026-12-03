/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";
import {
  calculateProfileCompletion,
  maskPhoneNumber,
  PropertyStats,
} from "@/lib/services/owner-profile";
import { emitOwnerProfileUpdated } from "@/lib/owner-notifications/integrations";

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
    const db = await getDb();
    const propertyOwnersCol = db.collection("propertyowners");
    const usersCol = db.collection("users");
    const ownerPropertiesCol = db.collection("ownerproperties");
    const hotelsCol = db.collection("hotels");
    const homestaysCol = db.collection("homestays");

    // Fetch canonical doc from propertyowners or users
    const canonicalIds = owner.canonicalOwnerIds;
    let fullDoc = await propertyOwnersCol.findOne({
      _id: { $in: canonicalIds },
    });

    if (!fullDoc) {
      fullDoc = await usersCol.findOne({
        _id: { $in: canonicalIds },
      });
    }

    // Inspect owner's properties for completion calculation
    const [ownerProps, hotels, homestays] = await Promise.all([
      ownerPropertiesCol
        .find({ ownerId: { $in: canonicalIds } })
        .project({ address: 1, city: 1, state: 1, hostName: 1, hostPhone: 1, contactPerson: 1 })
        .toArray(),
      hotelsCol
        .find({ ownerId: { $in: canonicalIds } })
        .project({ address: 1, city: 1, state: 1, hostName: 1, hostPhone: 1, contactPerson: 1 })
        .toArray(),
      homestaysCol
        .find({ ownerId: { $in: canonicalIds } })
        .project({ address: 1, city: 1, state: 1, hostName: 1, hostPhone: 1, contactPerson: 1 })
        .toArray(),
    ]);

    const allProps = [...ownerProps, ...hotels, ...homestays];
    const hasProps = allProps.length > 0;
    const hasAddressConfigured = hasProps
      ? allProps.some((p) => Boolean(p.address && p.city && p.state))
      : false;
    const hasContactConfigured = hasProps
      ? allProps.some(
          (p) =>
            Boolean(p.contactPerson?.name && p.contactPerson?.phone) ||
            Boolean(p.hostName && p.hostPhone)
        )
      : false;

    const propertyStats: PropertyStats = {
      hasProperties: hasProps,
      count: allProps.length,
      hasAddressConfigured,
      hasContactConfigured,
    };

    // Parse languages
    let languages: string[] = [];
    if (Array.isArray(fullDoc?.languages)) {
      languages = fullDoc.languages.map(String).filter(Boolean);
    } else if (typeof fullDoc?.languages === "string" && fullDoc.languages.trim()) {
      languages = fullDoc.languages
        .split(",")
        .map((s: string) => s.trim())
        .filter(Boolean);
    }

    // Determine authoritative KYC verification status
    // Must NOT treat ordinary email/mobile verification as completed KYC
    const kycCol = db.collection("owner_kyc_verifications");
    const verifiedKycDocs = await kycCol
      .find({
        canonicalOwnerId: { $in: canonicalIds },
        status: "VERIFIED",
      })
      .toArray();

    const hasPan = verifiedKycDocs.some((d) => d.documentType === "pan");
    const hasAadhaar = verifiedKycDocs.some((d) => d.documentType === "aadhaar");

    const isKycAuthoritativelyVerified = Boolean(
      (hasPan && hasAadhaar) ||
      fullDoc?.kycVerified === true ||
      (fullDoc?.verified === true && fullDoc?.kycDocuments && fullDoc?.kycAuditTrail)
    );

    const activeBankDoc = await db.collection("owner_bank_accounts").findOne({
      ownerId: { $in: canonicalIds },
      accountStatus: "ACTIVE",
    });
    const isBankReady = Boolean(activeBankDoc);

    const completion = calculateProfileCompletion(
      {
        ...owner,
        ...fullDoc,
        languages,
        verified: isKycAuthoritativelyVerified,
      },
      propertyStats,
      isBankReady
    );

    const rawPhone = fullDoc?.phone || fullDoc?.mobile || owner.phone || "";
    const secondaryPhone = fullDoc?.secondaryPhone || "";

    const response = {
      id: owner.id,
      ownerId: `YE-OWN-${owner.id.slice(-6).toUpperCase()}`,
      ownerName: fullDoc?.ownerName || fullDoc?.fullName || fullDoc?.name || owner.ownerName,
      fullName: fullDoc?.fullName || fullDoc?.ownerName || fullDoc?.name || owner.ownerName,
      email: owner.email,
      phone: rawPhone,
      maskedPhone: maskPhoneNumber(rawPhone),
      isPhoneVerified: Boolean(fullDoc?.isPhoneVerified || false),
      isEmailVerified: Boolean(fullDoc?.isEmailVerified || true),
      secondaryPhone,
      languages,
      profileImage: fullDoc?.profileImage || fullDoc?.avatar || owner.profileImage || "",
      businessName: fullDoc?.businessName || owner.businessName || "",
      businessType: fullDoc?.businessType || owner.businessType || "hotel",
      verified: isKycAuthoritativelyVerified,
      kycStatus: isKycAuthoritativelyVerified ? "verified" : (fullDoc?.kycStatus || "not_verified"),
      role: owner.role,
      active: owner.active,
      completionPercentage: completion.percentage,
      completionBreakdown: completion.breakdown,
      hasProperties: hasProps,
      propertiesCount: allProps.length,
    };

    return NextResponse.json(response, { status: 200 });
  } catch (error: any) {
    console.error("Error fetching owner profile:", error);
    return NextResponse.json(
      { error: error.message || "Failed to fetch profile" },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const body = await req.json();

    // 1. Check for attempt to modify protected authentication or administrative fields
    const PROTECTED_FIELDS = [
      "_id",
      "id",
      "email",
      "phone",
      "mobile",
      "role",
      "verified",
      "isVerified",
      "kycStatus",
      "kycVerified",
      "active",
      "status",
      "password",
      "commissionRate",
      "taxRate",
      "bankDetails",
      "bankAccounts",
      "settlementAccount",
      "canonicalOwnerIds",
    ];

    for (const field of PROTECTED_FIELDS) {
      if (body[field] !== undefined) {
        // If they send the same email/phone, it's harmless, but if they try to alter it:
        if (field === "email" && String(body.email).toLowerCase() === owner.email.toLowerCase()) {
          continue;
        }
        if (field === "phone" && String(body.phone).trim() === (owner.phone || "").trim()) {
          continue;
        }
        return NextResponse.json(
          {
            error: `Field '${field}' is protected and cannot be modified via profile update.`,
          },
          { status: 400 }
        );
      }
    }

    const updateFields: Record<string, any> = {};

    // 2. Validate Full Name
    const incomingName = body.fullName !== undefined ? body.fullName : body.ownerName;
    if (incomingName !== undefined) {
      const normalizedName = String(incomingName).trim().replace(/\s+/g, " ");
      if (normalizedName.length < 2) {
        return NextResponse.json(
          { error: "Full Name must be at least 2 characters long." },
          { status: 400 }
        );
      }
      if (normalizedName.length > 80) {
        return NextResponse.json(
          { error: "Full Name cannot exceed 80 characters." },
          { status: 400 }
        );
      }
      updateFields.ownerName = normalizedName;
      updateFields.fullName = normalizedName;
      updateFields.name = normalizedName;
    }

    // 3. Validate Secondary Phone
    if (body.secondaryPhone !== undefined) {
      const secPhone = String(body.secondaryPhone || "").trim();
      if (secPhone) {
        // Must contain digits, allows +, -, spaces, parentheses, 7-20 chars
        const phoneRegex = /^[+]?[\d\s\-()]{7,20}$/;
        if (!phoneRegex.test(secPhone)) {
          return NextResponse.json(
            { error: "Invalid secondary phone number format." },
            { status: 400 }
          );
        }
        updateFields.secondaryPhone = secPhone;
      } else {
        updateFields.secondaryPhone = "";
      }
    }

    // 4. Validate Languages Spoken
    if (body.languages !== undefined) {
      let rawList: any[] = [];
      if (Array.isArray(body.languages)) {
        rawList = body.languages;
      } else if (typeof body.languages === "string") {
        rawList = body.languages.split(",");
      }

      const deduplicated: string[] = [];
      const seen = new Set<string>();

      for (const item of rawList) {
        const cleaned = String(item || "").trim().replace(/\s+/g, " ");
        if (cleaned && cleaned.length <= 40) {
          const lower = cleaned.toLowerCase();
          if (!seen.has(lower)) {
            seen.add(lower);
            // Capitalize first letter of each word
            const titleCased = cleaned
              .split(" ")
              .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
              .join(" ");
            deduplicated.push(titleCased);
          }
        }
      }

      updateFields.languages = deduplicated;
    }

    // 5. Business Name (optional)
    if (body.businessName !== undefined) {
      updateFields.businessName = String(body.businessName).trim().slice(0, 100);
    }

    if (Object.keys(updateFields).length === 0) {
      return NextResponse.json(
        { error: "No valid editable fields provided." },
        { status: 400 }
      );
    }

    updateFields.updatedAt = new Date();

    const db = await getDb();
    const propertyOwnersCol = db.collection("propertyowners");
    const usersCol = db.collection("users");
    const canonicalIds = owner.canonicalOwnerIds;

    // Update in propertyowners
    await propertyOwnersCol.updateMany(
      { _id: { $in: canonicalIds } },
      { $set: updateFields }
    );

    // Also synchronize ownerName / fullName in users collection if account exists there
    if (updateFields.ownerName) {
      await usersCol.updateMany(
        { _id: { $in: canonicalIds } },
        {
          $set: {
            name: updateFields.ownerName,
            fullName: updateFields.fullName,
            updatedAt: new Date(),
          },
        }
      );
    }

    // Fetch refreshed profile to return
    let updatedDoc = await propertyOwnersCol.findOne({
      _id: { $in: canonicalIds },
    });
    if (!updatedDoc) {
      updatedDoc = await usersCol.findOne({
        _id: { $in: canonicalIds },
      });
    }

    const rawPhone = updatedDoc?.phone || updatedDoc?.mobile || owner.phone || "";
    const languages = Array.isArray(updatedDoc?.languages)
      ? updatedDoc.languages
      : [];

    // Owner notification system: only notify for meaningful profile changes
    // (full name / business name) to avoid noise from insignificant edits.
    const meaningfulChanges: string[] = [];
    if (updateFields.ownerName) meaningfulChanges.push("Full Name");
    if (updateFields.businessName) meaningfulChanges.push("Business Name");

    if (meaningfulChanges.length > 0) {
      try {
        await emitOwnerProfileUpdated(owner.id, meaningfulChanges);
      } catch (notifyError) {
        console.error("[owner-notifications] profile-updated hook error:", notifyError);
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: "Profile updated successfully.",
        profile: {
          id: owner.id,
          ownerId: `YE-OWN-${owner.id.slice(-6).toUpperCase()}`,
          ownerName: updatedDoc?.ownerName || updateFields.ownerName || owner.ownerName,
          fullName: updatedDoc?.fullName || updateFields.fullName || owner.ownerName,
          email: owner.email,
          phone: rawPhone,
          maskedPhone: maskPhoneNumber(rawPhone),
          secondaryPhone: updatedDoc?.secondaryPhone || "",
          languages,
          profileImage: updatedDoc?.profileImage || owner.profileImage || "",
          businessName: updatedDoc?.businessName || owner.businessName,
          businessType: updatedDoc?.businessType || owner.businessType,
          verified: Boolean(updatedDoc?.verified ?? owner.verified),
          role: owner.role,
        },
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error updating owner profile:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update profile" },
      { status: 500 }
    );
  }
}

// Backward compatibility for PUT requests
export async function PUT(req: NextRequest) {
  return PATCH(req);
}
