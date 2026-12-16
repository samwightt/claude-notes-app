import { UNREADABLE_IMAGE } from "./public-error";
import {
  loadOriginal,
  readAll,
  UnprocessableImageError,
  type ImageJobDeps,
} from "../images/loader";
import { needsDisplayCopy, prepareImage } from "../images/decode";
import { clearFailure, eventSources, ORIGINAL_MISSING, recordFailure } from "./failures";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { items } from "../db/schema";
import { library } from "../library";
import { displayKey, thumbnailKey } from "../storage/keys";

export const THUMBNAIL_SIZE = 480;
export const DISPLAY_SIZE = 4096;

export async function generateThumbnail(
  itemId: string,
  userId: string,
  { db, storage }: ImageJobDeps,
) {
  const loaded = await loadOriginal(itemId, userId, { db, storage });
  if (!loaded) return false;
  const { item, storageKey, original } = loaded;
  if (!original) {
    await recordFailure(db, "thumbnail", item, ORIGINAL_MISSING);
    throw new UnprocessableImageError(item.id, ORIGINAL_MISSING);
  }

  const bytes = await readAll(original.body);

  let display: Buffer | undefined;
  let thumbnail: Buffer;
  let size: { width: number; height: number } | undefined;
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
    const { width, height } = await sharp(thumbnail).metadata();
    if (width && height) size = { width, height };
  } catch (cause) {
    console.error(`Could not generate a thumbnail for ${item.id}`, cause);
    await recordFailure(db, "thumbnail", item, UNREADABLE_IMAGE);
    throw new UnprocessableImageError(item.id, UNREADABLE_IMAGE);
  }

  if (display) await storage.put(displayKey(storageKey), display, "image/webp");
  await storage.put(thumbnailKey(storageKey), thumbnail, "image/webp");
  await db
    .update(items)
    .set({
      displaySizeBytes: display?.byteLength ?? null,
      thumbnailSizeBytes: thumbnail.byteLength,
      ...size,
    })
    .where(library(db, userId).items.owned(eq(items.id, item.id)));
  if (item.thumbnailError || item.thumbnailRepairs > 0) await clearFailure(db, "thumbnail", item);
  await library(db, userId).events.record(item.id, {
    kind: "thumbnail_made",
    source: eventSources.thumbnail,
  });
  return true;
}
