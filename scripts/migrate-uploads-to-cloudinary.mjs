/**
 * Migrates GridFS "uploads" bucket files to Cloudinary.
 *
 * Usage:
 *   node --env-file=.env.local scripts/migrate-uploads-to-cloudinary.mjs            # dry run
 *   node --env-file=.env.local scripts/migrate-uploads-to-cloudinary.mjs --apply    # upload + map
 *   node --env-file=.env.local scripts/migrate-uploads-to-cloudinary.mjs --cleanup --yes  # drop GridFS data
 *
 * The fileId -> Cloudinary URL mapping is written to data/file-migration-map.json
 * (NOT MongoDB — the cluster may be over its storage quota and reject writes).
 * /api/files/[id] reads that JSON and 301-redirects old URLs to Cloudinary.
 *
 * Cloudinary public_ids are deterministic (mig-<fileId>) with overwrite enabled,
 * so re-running --apply is idempotent and never creates duplicates.
 */

import { MongoClient, GridFSBucket } from "mongodb";
import { v2 as cloudinary } from "cloudinary";
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";

const APPLY = process.argv.includes("--apply");
const CLEANUP = process.argv.includes("--cleanup");
const ASSUME_YES = process.argv.includes("--yes");
const CONCURRENCY = 4;

const MAP_PATH = path.join(process.cwd(), "data", "file-migration-map.json");
const MAP_DIR = path.dirname(MAP_PATH);

const MONGO_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || "travelexpertz";
const CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME;
const API_KEY = process.env.CLOUDINARY_API_KEY;
const API_SECRET = process.env.CLOUDINARY_API_SECRET;

if (!MONGO_URI) {
  console.error("Missing MONGODB_URI (run with --env-file=.env.local)");
  process.exit(1);
}
if ((APPLY || CLEANUP) && !(CLOUD_NAME && API_KEY && API_SECRET)) {
  console.error("Missing CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET");
  process.exit(1);
}
if (APPLY) {
  cloudinary.config({
    cloud_name: CLOUD_NAME,
    api_key: API_KEY,
    api_secret: API_SECRET,
    secure: true,
  });
}

async function loadMap() {
  try {
    return JSON.parse(await readFile(MAP_PATH, "utf-8"));
  } catch {
    return {};
  }
}

async function saveMap(map) {
  await mkdir(MAP_DIR, { recursive: true });
  await writeFile(MAP_PATH, JSON.stringify(map, null, 2));
}

const client = new MongoClient(MONGO_URI);
await client.connect();
const db = client.db(DB_NAME);
const bucket = new GridFSBucket(db, { bucketName: "uploads" });

function downloadGridFSFile(fileDoc) {
  return new Promise((resolve, reject) => {
    const stream = bucket.openDownloadStream(fileDoc._id);
    const chunks = [];
    stream.on("data", (c) => chunks.push(Buffer.from(c)));
    stream.on("error", reject);
    stream.on("end", () => resolve(Buffer.concat(chunks)));
  });
}

function uploadBuffer(buffer, fileId) {
  return new Promise((resolve, reject) => {
    cloudinary.uploader.upload_stream(
      {
        folder: "yatraexpertz/migrated",
        public_id: `mig-${fileId}`,
        overwrite: true,
        resource_type: "auto",
        tags: ["gridfs-migration"],
      },
      (err, result) => (err || !result ? reject(err || new Error("upload failed")) : resolve(result))
    ).end(buffer);
  });
}

async function runPool(items, worker) {
  const results = [];
  let idx = 0;
  async function next() {
    while (idx < items.length) {
      const i = idx++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, items.length) }, next));
  return results;
}

if (CLEANUP) {
  if (!ASSUME_YES) {
    console.error("Refusing to drop uploads.files/uploads.chunks without --yes");
    console.error("Verify images load via /api/files/{id} redirects FIRST.");
    process.exit(1);
  }
  const map = await loadMap();
  const mappedCount = Object.keys(map).length;
  const filesCount = await db.collection("uploads.files").countDocuments();
  console.log(`uploads.files docs: ${filesCount}, migration mappings: ${mappedCount}`);
  if (filesCount > 0 && mappedCount === 0) {
    console.error("No migration mappings found — aborting cleanup.");
    process.exit(1);
  }
  try {
    await db.collection("uploads.chunks").drop();
    await db.collection("uploads.files").drop();
    console.log("Dropped uploads.chunks and uploads.files. Storage reclaimed.");
  } catch (err) {
    console.error(`Cleanup failed: ${err.message}`);
    console.error("If the cluster is over its storage quota, Atlas blocks ALL writes including deletes.");
    console.error("Fix: temporarily upgrade the cluster tier in Atlas, re-run --cleanup, then downgrade.");
    process.exit(1);
  }
  await client.close();
  process.exit(0);
}

// --- List all files in the uploads bucket ---
const files = await bucket.find({}).sort({ uploadDate: 1 }).toArray();
console.log(`Found ${files.length} files in "uploads" GridFS bucket`);

const map = await loadMap();
const pending = files.filter((f) => !map[f._id.toString()]);

const totalBytes = files.reduce((s, f) => s + (f.length || 0), 0);
console.log(`Already mapped: ${Object.keys(map).length}, pending: ${pending.length}, total size: ${(totalBytes / 1048576).toFixed(1)} MB`);

if (!APPLY) {
  console.log("\nDRY RUN — pass --apply to upload to Cloudinary.");
  pending.slice(0, 10).forEach((f) =>
    console.log(`  would migrate: ${f.filename} (${((f.length || 0) / 1024).toFixed(0)} KB)`)
  );
  if (pending.length > 10) console.log(`  ... and ${pending.length - 10} more`);
  await client.close();
  process.exit(0);
}

let ok = 0;
let failed = 0;
const failures = [];
let mapDirty = false;

await runPool(pending, async (fileDoc) => {
  const fileId = fileDoc._id.toString();
  const label = `${fileDoc.filename} (${((fileDoc.length || 0) / 1024).toFixed(0)} KB)`;
  try {
    const buffer = await downloadGridFSFile(fileDoc);
    const result = await uploadBuffer(buffer, fileId);
    map[fileId] = result.secure_url;
    mapDirty = true;
    ok++;
    if (ok % 25 === 0 || ok === pending.length) {
      console.log(`progress: ${ok + failed}/${pending.length} (ok=${ok}, failed=${failed})`);
    }
    return { fileId, label, status: "ok" };
  } catch (err) {
    failed++;
    failures.push({ fileId, label, error: err.message });
    console.error(`FAILED ${label}: ${err.message}`);
    return { fileId, label, status: "failed" };
  }
});

if (mapDirty) await saveMap(map);

console.log(`\nDone. Migrated: ${ok}, Failed: ${failed}`);
if (failures.length) {
  console.log("Failures:");
  failures.forEach((f) => console.log(`  ${f.fileId} ${f.label} — ${f.error}`));
}
console.log(`\nMap written to ${MAP_PATH}`);
console.log("\nNext steps:");
console.log("  1. Restart the dev server (or wait for reload) and open pages — /api/files/{id} redirects to Cloudinary.");
console.log('  2. Then run: node --env-file=.env.local scripts/migrate-uploads-to-cloudinary.mjs --cleanup --yes');

await client.close();
