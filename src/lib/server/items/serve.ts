import type { Database } from "../db/types";
import { library } from "../library";
import { needsDisplayCopy } from "../images/decode";
import { displayKey, thumbnailKey } from "../storage/keys";
import type { ObjectStorage } from "../storage";

const IMMUTABLE_CACHE = "private, max-age=31536000, immutable";
const HOURLY_CACHE = "private, max-age=3600";

function imageResponse(
  body: ReadableStream<Uint8Array>,
  contentType: string,
  cacheControl: string,
) {
  return new Response(body, {
    headers: {
      "content-type": contentType,
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cache-control": cacheControl,
    },
  });
}

export type ItemVariant = "original" | "thumbnail" | "display";

export async function serveItemImage(
  { db, storage }: { db: Database; storage: ObjectStorage },
  userId: string,
  itemId: string,
  variant: ItemVariant,
) {
  const item = await library(db, userId).items.find(itemId);
  // Trashed images stay servable: the trash page shows them. Trashed links are not (see serveLinkImage).
  if (item?.kind !== "image" || !item.storageKey) return null;
  const derived =
    variant === "thumbnail" || (variant === "display" && needsDisplayCopy(item.mimeType));
  const key =
    variant === "thumbnail"
      ? thumbnailKey(item.storageKey)
      : derived
        ? displayKey(item.storageKey)
        : item.storageKey;
  const object = await storage.get(key);
  if (!object) return null;
  return imageResponse(
    object.body,
    derived ? "image/webp" : (object.contentType ?? "application/octet-stream"),
    IMMUTABLE_CACHE,
  );
}

export type LinkVariant = "preview" | "favicon";

export async function serveLinkImage(
  { db, storage }: { db: Database; storage: ObjectStorage },
  userId: string,
  itemId: string,
  variant: LinkVariant,
) {
  const item = await library(db, userId).items.find(itemId);
  if (item?.kind !== "link" || item.deletedAt) return null;
  const key = variant === "preview" ? item.imageKey : item.faviconKey;
  if (!key) return null;
  const object = await storage.get(key);
  if (!object) return null;
  return imageResponse(object.body, "image/webp", HOURLY_CACHE);
}
