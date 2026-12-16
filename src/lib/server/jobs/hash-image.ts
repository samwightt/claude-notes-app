import { and, eq, isNull } from "drizzle-orm";
import * as v from "valibot";
import { items } from "../db/schema";
import { differenceHash, sha256Hex } from "../images/hash";
import { readAll, type ThumbnailDeps } from "./thumbnail";

export async function hashImage(itemId: string, { db, storage }: ThumbnailDeps) {
  if (!v.is(v.pipe(v.string(), v.uuid()), itemId)) return false;
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const original = await storage.get(item.storageKey);
  if (!original) throw new Error(`Original ${item.storageKey} is not in storage`);

  const bytes = await readAll(original.body);
  const contentSha256 = item.contentSha256 ?? sha256Hex(bytes);
  if (!item.contentSha256) {
    await db.update(items).set({ contentSha256 }).where(eq(items.id, itemId));
  }
  await db
    .update(items)
    .set({ perceptualHash: await differenceHash(bytes, item.mimeType) })
    .where(eq(items.id, itemId));
  return true;
}

export async function enqueueMissingHashes(
  db: ThumbnailDeps["db"],
  enqueue: (itemId: string) => Promise<void>,
) {
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.kind, "image"), isNull(items.contentSha256)));
  for (const row of rows) await enqueue(row.id);
  return rows.length;
}
