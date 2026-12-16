import { eq } from "drizzle-orm";
import type { Database } from "../db/types";
import sharp from "sharp";
import * as v from "valibot";
import { items } from "../db/schema";
import type { ObjectStorage } from "../storage";
import { thumbnailKey } from "./keys";

export const THUMBNAIL_SIZE = 480;
const MAX_INPUT_PIXELS = 100_000_000;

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

  const thumbnail = await sharp(await readAll(original.body), {
    limitInputPixels: MAX_INPUT_PIXELS,
  })
    .rotate()
    .resize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  await storage.put(thumbnailKey(item.storageKey), thumbnail, "image/webp");
  return true;
}
