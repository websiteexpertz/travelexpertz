/**
 * Cloudinary media storage service.
 *
 * Used for public images (property photos, destination covers, gallery
 * images, review photos, etc.) uploaded via /api/upload. Replaces GridFS
 * "uploads" bucket so MongoDB storage stays small.
 *
 * Credentials come from env:
 *   CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 */

import { v2 as cloudinary, type UploadApiResponse } from "cloudinary";

let configured = false;

export function isCloudinaryConfigured(): boolean {
  return Boolean(
    process.env.CLOUDINARY_CLOUD_NAME &&
      process.env.CLOUDINARY_API_KEY &&
      process.env.CLOUDINARY_API_SECRET
  );
}

function ensureConfigured() {
  if (configured) return;
  if (!isCloudinaryConfigured()) {
    throw new Error(
      "Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET."
    );
  }
  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  configured = true;
}

export interface CloudinaryUploadResult {
  url: string;
  publicId: string;
  resourceType: string;
  bytes: number;
  format: string;
}

/**
 * Uploads a buffer to Cloudinary under the given folder.
 */
export async function uploadToCloudinary(
  buffer: Buffer,
  options: {
    folder?: string;
    publicId?: string;
    resourceType?: "image" | "video" | "raw" | "auto";
    tags?: string[];
  } = {}
): Promise<CloudinaryUploadResult> {
  ensureConfigured();

  const result = await new Promise<UploadApiResponse>(
    (resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder: options.folder || "yatraexpertz/uploads",
          public_id: options.publicId,
          resource_type: options.resourceType || "auto",
          tags: options.tags,
          use_filename: true,
          unique_filename: true,
        },
        (error, result) => {
          if (error || !result)
            reject(error || new Error("Cloudinary upload failed"));
          else resolve(result);
        }
      );
      uploadStream.end(buffer);
    }
  );

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
    bytes: result.bytes,
    format: result.format,
  };
}

/**
 * Builds a Cloudinary delivery URL for a public_id.
 */
export function cloudinaryUrl(publicId: string, options: { resourceType?: string } = {}): string {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  if (!cloudName) return "";
  const rt = options.resourceType === "video" ? "video" : "image";
  return `https://res.cloudinary.com/${cloudName}/${rt}/upload/${publicId}`;
}

/**
 * Deletes an asset from Cloudinary by public_id.
 */
export async function deleteFromCloudinary(publicId: string, resourceType: string = "image"): Promise<boolean> {
  try {
    ensureConfigured();
    const result = await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType as "image" | "video" | "raw",
    });
    return result.result === "ok" || result.result === "not found";
  } catch {
    return false;
  }
}
