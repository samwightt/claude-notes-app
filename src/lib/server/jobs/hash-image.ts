import { and, eq, isNull } from "drizzle-orm";
import { items } from "../db/schema";
import { library } from "../library";
import { differenceHash, sha256Hex } from "../images/hash";
import { loadOriginal, readAll, type ImageJobDeps } from "../images/loader";

export async function hashImage(itemId: string, userId: string, { db, storage }: ImageJobDeps) {
  const owned = library(db, userId);
  const loaded = await loadOriginal(itemId, userId, { db, storage });
  if (!loaded) return false;
  const { item, storageKey, original } = loaded;
  if (!original) throw new Error(`Original ${storageKey} is not in storage`);

  const bytes = await readAll(original.body);
  const contentSha256 = item.contentSha256 ?? sha256Hex(bytes);
  if (!item.contentSha256) {
    await db
      .update(items)
      .set({ contentSha256 })
      .where(owned.items.owned(eq(items.id, itemId)));
  }
  await db
    .update(items)
    .set({ perceptualHash: await differenceHash(bytes, item.mimeType) })
    .where(owned.items.owned(eq(items.id, itemId)));
  return true;
}

export async function enqueueMissingHashes(
  db: ImageJobDeps["db"],
  enqueue: (itemId: string, userId: string) => Promise<void>,
) {
  const rows = await db
    .select({ id: items.id, userId: items.userId })
    .from(items)
    .where(and(eq(items.kind, "image"), isNull(items.contentSha256)));
  for (const row of rows) await enqueue(row.id, row.userId);
  return rows.length;
}
