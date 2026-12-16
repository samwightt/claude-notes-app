import { eq } from "drizzle-orm";
import type { Database } from "../db/types";
import * as v from "valibot";
import { items } from "../db/schema";
import type { ObjectStorage } from "../storage";
import { needsDisplayCopy, prepareImage } from "../images/decode";
import { displayKey, thumbnailKey } from "./keys";

export const THUMBNAIL_SIZE = 480;
export const DISPLAY_SIZE = 4096;

export class UnprocessableImageError extends Error {
  constructor(
    readonly itemId: string,
    reason: string,
  ) {
    super(`Item ${itemId} cannot be decoded: ${reason}`);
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

export async function generateThumbnail(itemId: string, { db, storage }: ThumbnailDeps) {
  if (!v.is(v.pipe(v.string(), v.uuid()), itemId)) return false;
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const original = await storage.get(item.storageKey);
  if (!original) throw new Error(`Original ${item.storageKey} is not in storage`);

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
    await db.update(items).set({ thumbnailError: reason }).where(eq(items.id, item.id));
    throw new UnprocessableImageError(item.id, reason);
  }

  if (display) await storage.put(displayKey(item.storageKey), display, "image/webp");
  await storage.put(thumbnailKey(item.storageKey), thumbnail, "image/webp");
  if (item.thumbnailError) {
    await db.update(items).set({ thumbnailError: null }).where(eq(items.id, item.id));
  }
  return true;
}
