import { eq } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { thumbnailKey } from "../jobs/keys";
import type { ObjectStorage } from "../storage";

export type ItemVariant = "original" | "thumbnail";

export async function serveItemImage(
  { db, storage }: { db: Database; storage: ObjectStorage },
  itemId: string,
  variant: ItemVariant,
) {
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (item?.kind !== "image" || !item.storageKey) return null;
  const key = variant === "thumbnail" ? thumbnailKey(item.storageKey) : item.storageKey;
  const object = await storage.get(key);
  if (!object) return null;
  return new Response(object.body, {
    headers: {
      "content-type":
        variant === "thumbnail" ? "image/webp" : (object.contentType ?? "application/octet-stream"),
      "cache-control": "private, max-age=31536000, immutable",
    },
  });
}
