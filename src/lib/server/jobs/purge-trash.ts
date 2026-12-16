import { isNotNull, lt, and } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { library } from "../library";
import { trashCutoff } from "../../trash/retention";
import type { ObjectStorage } from "../storage";
import { displayKey, thumbnailKey } from "../storage/keys";

export async function purgeTrash(
  { db, storage }: { db: Database; storage: ObjectStorage },
  now = new Date(),
) {
  const cutoff = trashCutoff(now);
  const owners = await db
    .selectDistinct({ userId: items.userId })
    .from(items)
    .where(and(isNotNull(items.deletedAt), lt(items.deletedAt, cutoff)));
  let purged = 0;
  for (const { userId } of owners) {
    const removed = await library(db, userId).items.purgeTrashedBefore(cutoff);
    purged += removed.length;
    for (const item of removed) {
      const keys = item.storageKey
        ? [item.storageKey, thumbnailKey(item.storageKey), displayKey(item.storageKey)]
        : [];
      for (const key of [...keys, item.imageKey, item.faviconKey]) {
        if (!key) continue;
        try {
          await storage.delete(key);
        } catch (error) {
          console.error(`Could not delete ${key} while purging the trash`, error);
        }
      }
    }
  }
  return purged;
}
