import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { library } from "./library";
import { items } from "./db/schema";
import { appendToGroup, GroupError } from "./groups";
import { extractImageMetadata } from "./images/exif";
import { sha256Hex } from "./images/hash";
import type { Database } from "./db/types";
import { findExactDuplicates } from "./images/duplicates";
import type { ObjectStorage } from "./storage";

export const DEFAULT_MAX_UPLOAD_BYTES = 50 * 1024 * 1024;

export function maxUploadBytes() {
  const configured = Number(process.env.UPLOAD_MAX_BYTES);
  return Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MAX_UPLOAD_BYTES;
}

export class UploadError extends Error {
  constructor(
    readonly status: 400 | 413 | 415,
    message: string,
  ) {
    super(message);
  }
}

const HEIC_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs"]);
const HEIF_BRANDS = new Set(["mif1", "msf1"]);

function compatibleBrands(bytes: Uint8Array) {
  const size = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0);
  const end = Math.min(size, bytes.length, 256);
  const brands: string[] = [];
  for (let i = 16; i + 4 <= end; i += 4) brands.push(String.fromCharCode(...bytes.slice(i, i + 4)));
  return brands;
}

export function sniffImageType(bytes: Uint8Array): string | null {
  const startsWith = (sig: number[], offset = 0) => sig.every((b, i) => bytes[offset + i] === b);
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
    return "image/webp";
  }
  if (startsWith([0x66, 0x74, 0x79, 0x70], 4)) {
    const brand = String.fromCharCode(...bytes.slice(8, 12));
    if (brand === "avif" || brand === "avis") return "image/avif";
    if (
      HEIF_BRANDS.has(brand) &&
      compatibleBrands(bytes).some((b) => b === "avif" || b === "avis")
    ) {
      return "image/avif";
    }
    if (HEIC_BRANDS.has(brand)) return "image/heic";
    if (HEIF_BRANDS.has(brand)) return "image/heif";
  }
  return null;
}

export interface SaveImageInput {
  db: Database;
  userId: string;
  storage: ObjectStorage;
  file: File;
  lastModified?: number | null;
  maxBytes?: number;
}

export async function saveImageUpload({
  db,
  userId,
  storage,
  file,
  lastModified,
  maxBytes = maxUploadBytes(),
}: SaveImageInput) {
  if (file.size === 0) throw new UploadError(400, "The file is empty.");
  if (file.size > maxBytes) {
    throw new UploadError(413, `The file is larger than the ${maxBytes} byte limit.`);
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffImageType(bytes);
  if (!mimeType) {
    throw new UploadError(415, "Only PNG, JPEG, GIF, WebP, AVIF and HEIC images are accepted.");
  }

  const contentSha256 = sha256Hex(bytes);
  const metadata = await extractImageMetadata(bytes);
  const id = randomUUID();
  const storageKey = `originals/${id}`;
  const modified = lastModified != null && lastModified > 0 ? new Date(lastModified) : null;
  const fileLastModified = modified && !Number.isNaN(modified.getTime()) ? modified : null;
  const originalName =
    file.name
      .replace(/\p{Cc}/gu, "")
      .slice(0, 255)
      .trim() || null;

  await storage.put(storageKey, bytes, mimeType);
  try {
    const owned = library(db, userId);
    const row = await owned.items.insert({
      id,
      kind: "image",
      storageKey,
      originalName,
      mimeType,
      sizeBytes: bytes.byteLength,
      contentSha256,
      fileLastModified,
      ...metadata,
    });
    const exactDuplicates = await findExactDuplicates(db, contentSha256, {
      excludeId: row.id,
      scope: owned.items.owned(),
    }).catch(() => []);
    return { id: row.id, exactDuplicates };
  } catch (error) {
    await storage.delete(storageKey).catch(() => {});
    throw error;
  }
}

export interface UploadIntoGroupInput extends Omit<SaveImageInput, "db"> {
  db: PgAsyncDatabase<PgQueryResultHKT, any>;
  targetId: string;
  afterItemId?: string | null;
}

export async function saveImageUploadIntoGroup({
  targetId,
  afterItemId,
  ...input
}: UploadIntoGroupInput) {
  const { userId } = input;
  let id: string | undefined;
  try {
    return await input.db.transaction(async (tx) => {
      let position: number | undefined;
      if (afterItemId) {
        const [after] = await tx
          .select()
          .from(items)
          .where(and(eq(items.userId, userId), eq(items.id, afterItemId)));
        const inTarget =
          after?.groupId === targetId ||
          (after?.id === targetId && after.kind === "image" && !after.groupId);
        if (!after || !inTarget) throw new GroupError("afterItemId is not in the target group");
        position = after.groupId ? (after.position ?? 0) + 1 : 1;
      }
      const saved = await saveImageUpload({ ...input, db: tx as never });
      id = saved.id;
      const groupId = await appendToGroup(tx, userId, targetId, id, position);
      return { ...saved, groupId };
    });
  } catch (error) {
    if (id) await input.storage.delete(`originals/${id}`).catch(() => {});
    throw error;
  }
}
