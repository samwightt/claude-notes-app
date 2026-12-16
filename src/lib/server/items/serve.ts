import type { Database } from "../db/types";
import { library } from "../library";
import { needsDisplayCopy } from "../images/decode";
import { displayKey, thumbnailKey } from "../storage/keys";
import type { ObjectStorage } from "../storage";

export type ItemVariant = "original" | "thumbnail" | "display";

export async function serveItemImage(
  { db, storage }: { db: Database; storage: ObjectStorage },
  userId: string,
  itemId: string,
  variant: ItemVariant,
) {
  const item = await library(db, userId).items.find(itemId);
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
  return new Response(object.body, {
    headers: {
      "content-type": derived ? "image/webp" : (object.contentType ?? "application/octet-stream"),
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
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
  return new Response(object.body, {
    headers: {
      "content-type": "image/webp",
      "x-content-type-options": "nosniff",
      "content-security-policy": "sandbox",
      "cache-control": "private, max-age=3600",
    },
  });
}
