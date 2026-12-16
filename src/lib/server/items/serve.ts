import { eq } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { needsDisplayCopy } from "../images/decode";
import { displayKey, thumbnailKey } from "../jobs/keys";
import type { ObjectStorage } from "../storage";

export type ItemVariant = "original" | "thumbnail" | "display";

export async function serveItemImage(
  { db, storage }: { db: Database; storage: ObjectStorage },
  itemId: string,
  variant: ItemVariant,
) {
  if (!v.is(v.pipe(v.string(), v.uuid()), itemId)) return null;
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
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
