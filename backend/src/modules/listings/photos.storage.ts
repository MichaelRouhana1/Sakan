import { randomUUID } from "node:crypto";
import fs from "node:fs";
import fsPromises from "node:fs/promises";
import path from "node:path";
import multer from "multer";
import { loadEnv } from "../../config/env.js";

const env = loadEnv();

export const UPLOADS_ROOT = path.isAbsolute(env.UPLOAD_DIR)
  ? env.UPLOAD_DIR
  : path.resolve(process.cwd(), env.UPLOAD_DIR);

export const LISTING_PHOTOS_DIR = path.join(UPLOADS_ROOT, "listings");

fs.mkdirSync(LISTING_PHOTOS_DIR, { recursive: true });

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export type DetectedImageFormat = "jpeg" | "png" | "webp" | "heic";

const FORMAT_EXT: Record<DetectedImageFormat, string> = {
  jpeg: ".jpg",
  png: ".png",
  webp: ".webp",
  heic: ".heic",
};

const HEIF_BRANDS = new Set([
  "heic",
  "heix",
  "hevc",
  "hevx",
  "mif1",
  "msf1",
  "heim",
  "heis",
  "hevm",
  "hevs",
]);

function extForMime(mime: string): string {
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  if (mime === "image/heic" || mime === "image/heif") return ".heic";
  return ".jpg";
}

/**
 * Inspect real binary magic bytes from disk (never trust file extension or
 * client Content-Type). Also rejects HTML/SVG/script polyglots in the header.
 */
export async function detectImageFormatFromFile(
  filePath: string,
): Promise<DetectedImageFormat | null> {
  let handle: fsPromises.FileHandle | null = null;
  try {
    handle = await fsPromises.open(filePath, "r");
    const stat = await handle.stat();
    if (stat.size < 12) return null;

    const probeLen = Math.min(stat.size, 4096);
    const buf = Buffer.alloc(probeLen);
    const { bytesRead } = await handle.read(buf, 0, probeLen, 0);
    if (bytesRead < 12) return null;

    // Reject obvious HTML/SVG/XML/script polyglots in leading bytes.
    const asciiPrefix = buf
      .subarray(0, Math.min(bytesRead, 512))
      .toString("latin1")
      .toLowerCase();
    if (
      asciiPrefix.includes("<script") ||
      asciiPrefix.includes("<svg") ||
      asciiPrefix.includes("<!doctype html") ||
      asciiPrefix.includes("<html")
    ) {
      return null;
    }

    // JPEG: FF D8 FF
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return "jpeg";
    }

    // PNG: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    ) {
      return "png";
    }

    // WebP: RIFF....WEBP
    if (
      buf.toString("ascii", 0, 4) === "RIFF" &&
      buf.toString("ascii", 8, 12) === "WEBP"
    ) {
      return "webp";
    }

    // HEIC / HEIF: ISO BMFF ftyp box at bytes 4..8 with valid HEIF brand
    if (bytesRead >= 16 && buf.toString("ascii", 4, 8) === "ftyp") {
      const majorBrand = buf.toString("ascii", 8, 12).toLowerCase();
      if (HEIF_BRANDS.has(majorBrand)) return "heic";
      const boxSize = Math.min(buf.readUInt32BE(0), bytesRead);
      for (let off = 16; off + 4 <= boxSize; off += 4) {
        const compat = buf.toString("ascii", off, off + 4).toLowerCase();
        if (HEIF_BRANDS.has(compat)) return "heic";
      }
    }

    return null;
  } catch {
    return null;
  } finally {
    await handle?.close().catch(() => {});
  }
}

export async function removeUploadedFiles(
  files: Express.Multer.File[] | undefined,
): Promise<void> {
  if (!files || files.length === 0) return;
  await Promise.all(
    files.map((file) =>
      file.path ? fsPromises.unlink(file.path).catch(() => {}) : Promise.resolve(),
    ),
  );
}

/**
 * Verify every uploaded file by real magic bytes and ensure its on-disk
 * filename extension matches the detected format. Deletes all uploaded files
 * from the batch if any single file fails inspection.
 */
export async function verifyAndFinalizeUploadedPhotos(
  files: Express.Multer.File[],
): Promise<string[]> {
  const verified: Array<{ file: Express.Multer.File; format: DetectedImageFormat }> = [];
  for (const file of files) {
    const format = await detectImageFormatFromFile(file.path);
    if (!format) {
      await removeUploadedFiles(files);
      throw new Error("Only JPEG, PNG, WebP, or HEIC images are allowed");
    }
    verified.push({ file, format });
  }

  const finalNames: string[] = [];
  for (const { file, format } of verified) {
    const expectedExt = FORMAT_EXT[format];
    const currentExt = path.extname(file.filename).toLowerCase();
    if (currentExt !== expectedExt) {
      const nextName = `${randomUUID()}${expectedExt}`;
      const nextPath = path.join(LISTING_PHOTOS_DIR, nextName);
      await fsPromises.rename(file.path, nextPath);
      file.filename = nextName;
      file.path = nextPath;
    }
    finalNames.push(file.filename);
  }
  return finalNames;
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    cb(null, LISTING_PHOTOS_DIR);
  },
  filename: (_req, file, cb) => {
    cb(null, `${randomUUID()}${extForMime(file.mimetype)}`);
  },
});

export const listingPhotoUpload = multer({
  storage,
  limits: {
    fileSize: 8 * 1024 * 1024,
    files: 15,
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      cb(new Error("Only JPEG, PNG, WebP, or HEIC images are allowed"));
      return;
    }
    cb(null, true);
  },
});

const SAFE_HOST_RE = /^[a-z0-9.-]+(?::\d{1,5})?$/i;

/** Build a device-reachable absolute URL for a stored file. */
export function publicUrlForUpload(
  filename: string,
  reqHost?: string,
): string {
  const safeFilename = path.basename(filename);
  const relative = `/uploads/listings/${safeFilename}`;
  if (env.PUBLIC_BASE_URL) {
    return `${env.PUBLIC_BASE_URL.replace(/\/$/, "")}${relative}`;
  }
  if (
    env.NODE_ENV !== "production" &&
    reqHost &&
    SAFE_HOST_RE.test(reqHost.trim())
  ) {
    return `http://${reqHost.trim()}${relative}`;
  }
  return `http://localhost:${env.PORT}${relative}`;
}
