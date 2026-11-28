/* eslint-disable @typescript-eslint/no-explicit-any */
import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb, getGridFSBucket } from "@/lib/db";
import { verifyAndReconcileOwner } from "@/lib/owner-auth";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// 4.5MB safe limit for Vercel Serverless Function request payloads (unconfigurable 4.5MB limit)
const MAX_FILE_SIZE = 4.5 * 1024 * 1024;

/**
 * Validate image magic bytes to prevent forged file extensions (e.g. .exe or script renamed to .png)
 */
function validateImageMagicBytes(buffer: Buffer): { valid: boolean; mimeType: string } {
  if (buffer.length < 12) {
    return { valid: false, mimeType: "" };
  }

  // 1. JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { valid: true, mimeType: "image/jpeg" };
  }

  // 2. PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { valid: true, mimeType: "image/png" };
  }

  // 3. WebP: RIFF (bytes 0-3) ... WEBP (bytes 8-11)
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { valid: true, mimeType: "image/webp" };
  }

  return { valid: false, mimeType: "" };
}

export async function POST(req: NextRequest) {
  try {
    const authResult = await verifyAndReconcileOwner(req);
    if (!authResult.success || !authResult.owner) {
      return NextResponse.json(
        { error: authResult.error || "Unauthorized" },
        { status: authResult.status || 401 }
      );
    }

    const { owner } = authResult;
    const formData = await req.formData();
    const file = formData.get("file") as File | null;

    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }

    // 1. Size check
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: `File size exceeds limit of 4.5MB for serverless uploads (received ${(file.size / 1024 / 1024).toFixed(2)}MB)` },
        { status: 400 }
      );
    }

    // 2. Read bytes for signature inspection
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    const { valid, mimeType } = validateImageMagicBytes(buffer);
    if (!valid) {
      return NextResponse.json(
        { error: "Invalid image format. Only JPEG, PNG, and WebP files with valid headers are accepted." },
        { status: 400 }
      );
    }

    const bucket = await getGridFSBucket("uploads");
    const db = await getDb();
    const propertyOwnersCol = db.collection("propertyowners");
    const usersCol = db.collection("users");
    const canonicalIds = owner.canonicalOwnerIds;

    // 3. Fetch existing profile image to clean up if it was a previously uploaded GridFS file
    const existingDoc = await propertyOwnersCol.findOne({ _id: { $in: canonicalIds } });
    const oldImage = existingDoc?.profileImage || owner.profileImage;

    if (oldImage && typeof oldImage === "string" && oldImage.startsWith("/api/files/")) {
      const oldId = oldImage.replace("/api/files/", "").trim();
      if (ObjectId.isValid(oldId)) {
        try {
          const oldFiles = await bucket.find({ _id: new ObjectId(oldId) }).toArray();
          const oldFile = oldFiles[0];
          // Only delete if it belongs to this owner
          if (
            oldFile?.metadata?.ownerId &&
            canonicalIds.some((cid) => String(cid) === String(oldFile.metadata?.ownerId))
          ) {
            await bucket.delete(new ObjectId(oldId));
          }
        } catch (delErr) {
          // Non-blocking cleanup failure
          console.warn("Could not delete old profile image file:", delErr);
        }
      }
    }

    // 4. Upload new file to GridFS
    const timestamp = Date.now();
    const randomStr = Math.random().toString(36).substring(7);
    const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
    const filename = `owner-avatar-${owner.id}-${timestamp}-${randomStr}.${ext}`;

    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        contentType: mimeType,
        originalName: file.name,
        ownerId: owner.id,
        purpose: "profile_image",
        uploadedAt: new Date(),
        size: file.size,
      },
    });

    await new Promise<void>((resolve, reject) => {
      uploadStream.on("error", reject);
      uploadStream.on("finish", () => resolve());
      uploadStream.end(buffer);
    });

    const fileUrl = `/api/files/${uploadStream.id}`;

    // 5. Update owner documents with new profile image URL
    await propertyOwnersCol.updateMany(
      { _id: { $in: canonicalIds } },
      { $set: { profileImage: fileUrl, updatedAt: new Date() } }
    );

    await usersCol.updateMany(
      { _id: { $in: canonicalIds } },
      { $set: { profileImage: fileUrl, avatar: fileUrl, updatedAt: new Date() } }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Profile photograph updated successfully.",
        profileImage: fileUrl,
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error uploading profile image:", error);
    return NextResponse.json(
      { error: error.message || "Failed to upload profile image" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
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
    const canonicalIds = owner.canonicalOwnerIds;
    const bucket = await getGridFSBucket("uploads");

    // Fetch existing image to delete from GridFS
    const existingDoc = await propertyOwnersCol.findOne({ _id: { $in: canonicalIds } });
    const oldImage = existingDoc?.profileImage || owner.profileImage;

    if (oldImage && typeof oldImage === "string" && oldImage.startsWith("/api/files/")) {
      const oldId = oldImage.replace("/api/files/", "").trim();
      if (ObjectId.isValid(oldId)) {
        try {
          const oldFiles = await bucket.find({ _id: new ObjectId(oldId) }).toArray();
          const oldFile = oldFiles[0];
          if (
            oldFile?.metadata?.ownerId &&
            canonicalIds.some((cid) => String(cid) === String(oldFile.metadata?.ownerId))
          ) {
            await bucket.delete(new ObjectId(oldId));
          }
        } catch (delErr) {
          console.warn("Could not delete profile image from GridFS:", delErr);
        }
      }
    }

    // Unset profile image across canonical documents
    await propertyOwnersCol.updateMany(
      { _id: { $in: canonicalIds } },
      { $set: { profileImage: "", updatedAt: new Date() } }
    );

    await usersCol.updateMany(
      { _id: { $in: canonicalIds } },
      { $set: { profileImage: "", avatar: "", updatedAt: new Date() } }
    );

    return NextResponse.json(
      {
        success: true,
        message: "Profile photograph removed successfully.",
        profileImage: "",
      },
      { status: 200 }
    );
  } catch (error: any) {
    console.error("Error deleting profile image:", error);
    return NextResponse.json(
      { error: error.message || "Failed to remove profile image" },
      { status: 500 }
    );
  }
}
