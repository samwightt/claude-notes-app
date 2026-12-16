import type { Database } from "../db/types";
import { library } from "../library";
import type { ObjectStorage } from "../storage";
import { needsDisplayCopy, prepareImage } from "../images/decode";
import { clearFailure, ORIGINAL_MISSING, recordFailure } from "./failures";
import { displayKey, thumbnailKey } from "./keys";

export const THUMBNAIL_SIZE = 480;
export const DISPLAY_SIZE = 4096;

export class UnprocessableImageError extends Error {
  constructor(
    readonly itemId: string,
    reason: string,
  ) {
    super(`Item ${itemId} cannot be processed: ${reason}`);
    this.name = "UnprocessableImageError";
  }
}

export interface ThumbnailDeps {
  db: Database;
  storage: ObjectStorage;
}

export async function readAll(body: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function generateThumbnail(
  itemId: string,
  userId: string,
  { db, storage }: ThumbnailDeps,
) {
  const owned = library(db, userId);
  const item = await owned.items.find(itemId);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const original = await storage.get(item.storageKey);
  if (!original) {
    await recordFailure(db, "thumbnail", item, ORIGINAL_MISSING);
    throw new UnprocessableImageError(item.id, ORIGINAL_MISSING);
  }

  const bytes = await readAll(original.body);

  let display: Buffer | undefined;
  let thumbnail: Buffer;
  try {
    const open = await prepareImage(bytes, item.mimeType);
    if (needsDisplayCopy(item.mimeType)) {
      display = await open()
        .resize(DISPLAY_SIZE, DISPLAY_SIZE, { fit: "inside", withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer();
    }
    thumbnail = await open()
      .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    await recordFailure(db, "thumbnail", item, reason);
    throw new UnprocessableImageError(item.id, reason);
  }

  if (display) await storage.put(displayKey(item.storageKey), display, "image/webp");
  await storage.put(thumbnailKey(item.storageKey), thumbnail, "image/webp");
  if (item.thumbnailError || item.thumbnailRepairs > 0) await clearFailure(db, "thumbnail", item);
  return true;
}
