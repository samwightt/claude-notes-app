import { and, asc, eq, gt, isNotNull, isNull, lt } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { needsDisplayCopy } from "../images/decode";
import type { ObjectStorage } from "../storage";
import { displayKey, thumbnailKey } from "./keys";

export const SWEEP_GRACE_MS = 2 * 60 * 1000;
const BATCH_SIZE = 200;

export interface SweepDeps {
  db: Database;
  storage: ObjectStorage;
  enqueue: (itemId: string, userId: string) => Promise<boolean>;
  now?: Date;
  graceMs?: number;
}

async function exists(storage: ObjectStorage, key: string) {
  const object = await storage.get(key);
  if (!object) return false;
  await object.body.cancel();
  return true;
}

export async function sweepMissingThumbnails({
  db,
  storage,
  enqueue,
  now = new Date(),
  graceMs = SWEEP_GRACE_MS,
}: SweepDeps) {
  const cutoff = new Date(now.getTime() - graceMs);
  const result = { checked: 0, enqueued: 0, skipped: 0, failed: 0 };
  let after: string | undefined;
  for (;;) {
    const batch = await db
      .select()
      .from(items)
      .where(
        and(
          eq(items.kind, "image"),
          isNotNull(items.storageKey),
          isNull(items.thumbnailError),
          lt(items.createdAt, cutoff),
          after ? gt(items.id, after) : undefined,
        ),
      )
      .orderBy(asc(items.id))
      .limit(BATCH_SIZE);
    for (const item of batch) {
      result.checked++;
      const storageKey = item.storageKey!;
      const keys = [thumbnailKey(storageKey)];
      if (needsDisplayCopy(item.mimeType)) keys.push(displayKey(storageKey));
      const present = await Promise.all(keys.map((key) => exists(storage, key)));
      if (present.every(Boolean)) continue;
      try {
        if (await enqueue(item.id, item.userId)) result.enqueued++;
        else result.skipped++;
      } catch (error) {
        result.failed++;
        console.error(`Sweep could not enqueue thumbnail for ${item.id}`, error);
      }
    }
    if (batch.length < BATCH_SIZE) break;
    after = batch[batch.length - 1].id;
  }
  if (result.enqueued > 0 || result.failed > 0) {
    console.warn(
      `Thumbnail sweep: ${result.enqueued} of ${result.checked} items re-enqueued, ${result.failed} failed`,
    );
  }
  return result;
}

export type OcrSweepDeps = Pick<SweepDeps, "db" | "enqueue" | "now" | "graceMs">;

export async function sweepMissingOcr({
  db,
  enqueue,
  now = new Date(),
  graceMs = SWEEP_GRACE_MS,
}: OcrSweepDeps) {
  const cutoff = new Date(now.getTime() - graceMs);
  const result = { checked: 0, enqueued: 0, skipped: 0, failed: 0 };
  let after: string | undefined;
  for (;;) {
    const batch = await db
      .select({ id: items.id, userId: items.userId })
      .from(items)
      .where(
        and(
          eq(items.kind, "image"),
          isNotNull(items.storageKey),
          isNull(items.deletedAt),
          isNull(items.ocrAt),
          isNull(items.ocrError),
          isNull(items.thumbnailError),
          lt(items.createdAt, cutoff),
          after ? gt(items.id, after) : undefined,
        ),
      )
      .orderBy(asc(items.id))
      .limit(BATCH_SIZE);
    for (const item of batch) {
      result.checked++;
      try {
        if (await enqueue(item.id, item.userId)) result.enqueued++;
        else result.skipped++;
      } catch (error) {
        result.failed++;
        console.error(`Sweep could not enqueue OCR for ${item.id}`, error);
      }
    }
    if (batch.length < BATCH_SIZE) break;
    after = batch[batch.length - 1].id;
  }
  if (result.enqueued > 0 || result.failed > 0) {
    console.warn(
      `OCR sweep: ${result.enqueued} of ${result.checked} items enqueued, ${result.failed} failed`,
    );
  }
  return result;
}
