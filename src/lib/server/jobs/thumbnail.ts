import { eq } from "drizzle-orm";
import type { Database } from "../db/types";
import * as v from "valibot";
import { items } from "../db/schema";
import type { ObjectStorage } from "../storage";
import { needsDisplayCopy, openImage } from "../images/decode";
import { displayKey, thumbnailKey } from "./keys";

export const THUMBNAIL_SIZE = 480;
export const DISPLAY_SIZE = 4096;

export interface ThumbnailDeps {
  db: Database;
  storage: ObjectStorage;
}

async function readAll(body: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function generateThumbnail(itemId: string, { db, storage }: ThumbnailDeps) {
  if (!v.is(v.pipe(v.string(), v.uuid()), itemId)) return false;
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const original = await storage.get(item.storageKey);
  if (!original) throw new Error(`Original ${item.storageKey} is not in storage`);

  const bytes = await readAll(original.body);

  if (needsDisplayCopy(item.mimeType)) {
    const display = await (
      await openImage(bytes, item.mimeType)
    )
      .resize(DISPLAY_SIZE, DISPLAY_SIZE, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 88 })
      .toBuffer();
    await storage.put(displayKey(item.storageKey), display, "image/webp");
  }

  const thumbnail = await (
    await openImage(bytes, item.mimeType)
  )
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  await storage.put(thumbnailKey(item.storageKey), thumbnail, "image/webp");
  return true;
}
