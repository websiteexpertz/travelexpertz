import { NextRequest, NextResponse } from "next/server";
import { ObjectId } from "mongodb";
import { getDb, getGridFSBucket } from "@/lib/db";
import { getUserFromRequest } from "@/lib/middleware/auth";

export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 4.5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

function validateImageMagicBytes(buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return true;
  // PNG
  if (
    buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47 &&
    buffer[4] === 0x0d && buffer[5] === 0x0a && buffer[6] === 0x1a && buffer[7] === 0x0a
  ) return true;
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46 &&
    buffer[8] === 0x57 && buffer[9] === 0x45 && buffer[10] === 0x42 && buffer[11] === 0x50
  ) return true;
  return false;
}

export async function POST(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) {
      return NextResponse.json({ error: "No image file provided" }, { status: 400 });
    }
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: "File size exceeds the 4.5MB limit." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!ALLOWED_MIME.has(file.type) || !validateImageMagicBytes(buffer)) {
      return NextResponse.json(
        { error: "Invalid image format. Only JPEG, PNG, and WebP images are accepted." },
        { status: 400 }
      );
    }

    const bucket = await getGridFSBucket("uploads");
    const db = await getDb();
    const userId = new ObjectId(user.userId);

    // Clean up a previously uploaded GridFS avatar if present.
    const existing = await db.collection("user_profiles").findOne({ userId });
    const oldImage = existing?.profileImage;
    if (typeof oldImage === "string" && oldImage.startsWith("/api/files/")) {
      const oldId = oldImage.replace("/api/files/", "").trim();
      if (ObjectId.isValid(oldId)) {
        try {
          await bucket.delete(new ObjectId(oldId));
        } catch {
          // Non-blocking cleanup failure
        }
      }
    }

    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const filename = `traveller-avatar-${user.userId}-${Date.now()}-${Math.random()
      .toString(36)
      .substring(7)}.${ext}`;

    const uploadStream = bucket.openUploadStream(filename, {
      metadata: {
        contentType: file.type,
        originalName: file.name,
        userId: user.userId,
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

    await db.collection("user_profiles").updateOne(
      { userId },
      { $set: { profileImage: fileUrl, updatedAt: new Date() } },
      { upsert: true }
    );

    return NextResponse.json({ success: true, image: fileUrl });
  } catch (error) {
    console.error("Traveller profile image upload error:", error);
    return NextResponse.json({ error: "Failed to upload profile photo" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = getUserFromRequest(request);
    if (!user) {
      return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
    }

    const db = await getDb();
    const userId = new ObjectId(user.userId);
    const existing = await db.collection("user_profiles").findOne({ userId });
    const oldImage = existing?.profileImage;

    await db.collection("user_profiles").updateOne(
      { userId },
      { $set: { profileImage: "", updatedAt: new Date() } }
    );

    if (typeof oldImage === "string" && oldImage.startsWith("/api/files/")) {
      const oldId = oldImage.replace("/api/files/", "").trim();
      if (ObjectId.isValid(oldId)) {
        try {
          const bucket = await getGridFSBucket("uploads");
          await bucket.delete(new ObjectId(oldId));
        } catch {
          // Non-blocking cleanup failure
        }
      }
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Traveller profile image delete error:", error);
    return NextResponse.json({ error: "Failed to remove profile photo" }, { status: 500 });
  }
}
