/**
 * Client-side image optimization.
 *
 * Resizes images to a maximum dimension and re-encodes them as WebP
 * (JPEG fallback) at near-lossless quality. Only returns the compressed
 * file when it is actually smaller than the original — quality is never
 * sacrificed for an already-optimal file.
 */

export interface CompressImageOptions {
  /** Maximum width/height in pixels (default 3000) */
  maxDimension?: number;
  /** WebP quality 0-1 (default 0.95 — visually identical to source) */
  quality?: number;
  /**
   * Files at or below this size (bytes) AND within maxDimension are
   * uploaded completely untouched — no re-encode, zero quality change.
   * Default 2MB.
   */
  preserveBelowBytes?: number;
}

function loadBitmap(file: File): Promise<ImageBitmap> {
  if (typeof createImageBitmap === "function") {
    return createImageBitmap(file, { imageOrientation: "from-image" });
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      createImageBitmap(img).then(resolve, reject);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not decode image"));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, mime, quality));
}

/**
 * Compresses an image File. Returns the original File unchanged when:
 * - the file is not a browser-decodable image
 * - compression fails
 * - the result is not smaller than the original
 */
export async function compressImageFile(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  const maxDimension = options.maxDimension ?? 3000;
  const quality = options.quality ?? 0.95;
  const preserveBelowBytes = options.preserveBelowBytes ?? 2 * 1024 * 1024;

  if (!file.type.startsWith("image/")) return file;

  // Already-efficient files are uploaded completely untouched —
  // no decode, no re-encode, zero quality change.
  if (file.size <= preserveBelowBytes) return file;

  try {
    const bitmap = await loadBitmap(file);
    const { width, height } = bitmap;

    // Within dimension limits and already a reasonably-sized file:
    // keep the original instead of re-encoding.
    if (
      Math.max(width, height) <= maxDimension &&
      file.size <= preserveBelowBytes * 2
    ) {
      bitmap.close?.();
      return file;
    }

    const scale = Math.min(1, maxDimension / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close?.();
      return file;
    }

    // White background guards against transparency -> black on JPEG fallback
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(bitmap, 0, 0, targetW, targetH);
    bitmap.close?.();

    // Prefer WebP; fall back to JPEG if the browser can't encode WebP
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    let outType = "image/webp";
    let ext = "webp";
    if (!blob || !blob.type.startsWith("image/webp")) {
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
      outType = "image/jpeg";
      ext = "jpg";
    }
    if (!blob || blob.size >= file.size) return file;

    const baseName = file.name.replace(/\.[a-z0-9]+$/i, "");
    return new File([blob], `${baseName}.${ext}`, {
      type: outType,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
