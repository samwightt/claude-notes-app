import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import sharp from "sharp";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { readAll } from "../images/loader";
import type { ObjectStorage } from "../storage";
import { thumbnailKey } from "../storage/keys";

const BATCH_SIZE = 200;

export async function backfillDimensions({
  db,
  storage,
  limit = BATCH_SIZE,
}: {
  db: Database;
  storage: ObjectStorage;
  limit?: number;
}) {
  const batch = await db
    .select({ id: items.id, storageKey: items.storageKey })
    .from(items)
    .where(
      and(
        eq(items.kind, "image"),
        isNotNull(items.storageKey),
        isNotNull(items.thumbnailSizeBytes),
        isNull(items.width),
      ),
    )
    .orderBy(asc(items.id))
    .limit(limit);
  let filled = 0;
  for (const item of batch) {
    const stored = await storage.get(thumbnailKey(item.storageKey!));
    if (!stored) continue;
    let size = { width: 0, height: 0 };
    try {
      const meta = await sharp(await readAll(stored.body)).metadata();
      if (meta.width && meta.height) size = { width: meta.width, height: meta.height };
    } catch {
      // an unreadable thumbnail is recorded as unmeasured so it is not retried every sweep
    }
    await db.update(items).set(size).where(eq(items.id, item.id));
    filled++;
  }
  return filled;
}
