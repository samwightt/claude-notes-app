import { and, asc, eq, gt, isNotNull, isNull, lt, ne, or, type SQL } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { needsDisplayCopy } from "../images/decode";
import type { ObjectStorage } from "../storage";
import {
  clearedFailure,
  countRepair,
  failureColumns,
  MAX_REPAIRS,
  ORIGINAL_MISSING,
  recordFailure,
  RETRY_FAILED_AFTER_MS,
  type FailureKind,
} from "./failures";
import { displayKey, thumbnailKey } from "../storage/keys";

export const SWEEP_GRACE_MS = 2 * 60 * 1000;
const BATCH_SIZE = 200;

type Item = typeof items.$inferSelect;

export interface SweepDeps {
  db: Database;
  storage: ObjectStorage;
  enqueue: (itemId: string, userId: string) => Promise<boolean>;
  now?: Date;
  graceMs?: number;
}

export type OcrSweepDeps = Pick<SweepDeps, "db" | "enqueue" | "now" | "graceMs">;

interface SweepSpec {
  kind: FailureKind;
  label: string;
  conditions: SQL[];
  needsRepair?: (item: Item) => Promise<boolean>;
}

interface SweepRun {
  db: Database;
  enqueue: SweepDeps["enqueue"];
  now: Date;
  graceMs: number;
}

async function retryOldFailures({ kind, conditions }: SweepSpec, { db, now }: SweepRun) {
  const { error, errorAt } = failureColumns[kind];
  const stale = new Date(now.getTime() - RETRY_FAILED_AFTER_MS);
  const where = and(
    isNotNull(error),
    ne(error, ORIGINAL_MISSING),
    or(isNull(errorAt), lt(errorAt, stale)),
    eq(items.kind, "image"),
    isNotNull(items.storageKey),
    ...conditions,
  );
  const cleared = await db
    .update(items)
    .set(clearedFailure(kind))
    .where(where)
    .returning({ id: items.id });
  return cleared.length;
}

async function runSweep(spec: SweepSpec, run: SweepRun) {
  const { kind, label, conditions, needsRepair } = spec;
  const { db, enqueue, now, graceMs } = run;
  const { error } = failureColumns[kind];
  const cutoff = new Date(now.getTime() - graceMs);
  const result = { checked: 0, enqueued: 0, skipped: 0, failed: 0, abandoned: 0, retried: 0 };
  result.retried = await retryOldFailures(spec, run);
  let after: string | undefined;
  for (;;) {
    const batch = await db
      .select()
      .from(items)
      .where(
        and(
          eq(items.kind, "image"),
          isNotNull(items.storageKey),
          isNull(error),
          lt(items.createdAt, cutoff),
          after ? gt(items.id, after) : undefined,
          ...conditions,
        ),
      )
      .orderBy(asc(items.id))
      .limit(BATCH_SIZE);
    for (const item of batch) {
      result.checked++;
      try {
        if (needsRepair && !(await needsRepair(item))) continue;
      } catch (cause) {
        result.failed++;
        console.error(`Sweep could not check ${label} for ${item.id}`, cause);
        continue;
      }
      const attempts = kind === "thumbnail" ? item.thumbnailRepairs : item.ocrRepairs;
      if (attempts >= MAX_REPAIRS) {
        await recordFailure(db, kind, item, `gave up after ${MAX_REPAIRS} repair attempts`, now);
        result.abandoned++;
        console.error(`Sweep gave up on ${label} for ${item.id} after ${MAX_REPAIRS} repairs`);
        continue;
      }
      await countRepair(db, kind, item);
      try {
        if (await enqueue(item.id, item.userId)) {
          result.enqueued++;
          continue;
        }
        result.skipped++;
        await countRepair(db, kind, item, -1);
      } catch (cause) {
        result.failed++;
        await countRepair(db, kind, item, -1);
        console.error(`Sweep could not enqueue ${label} for ${item.id}`, cause);
      }
    }
    if (batch.length < BATCH_SIZE) break;
    after = batch[batch.length - 1].id;
  }
  if (result.enqueued > 0 || result.failed > 0 || result.abandoned > 0 || result.retried > 0) {
    console.warn(
      `${label} sweep: ${result.enqueued} of ${result.checked} items re-enqueued, ${result.failed} failed, ${result.abandoned} given up on, ${result.retried} old failures cleared for retry`,
    );
  }
  return result;
}

async function hasAll(storage: ObjectStorage, keys: string[]) {
  const present = await Promise.all(keys.map((key) => storage.exists(key)));
  return present.every(Boolean);
}

export function sweepMissingThumbnails({
  db,
  storage,
  enqueue,
  now = new Date(),
  graceMs = SWEEP_GRACE_MS,
}: SweepDeps) {
  return runSweep(
    {
      kind: "thumbnail",
      label: "Thumbnail",
      conditions: [],
      needsRepair: async (item) => {
        if (item.thumbnailSizeBytes === null) return true;
        if (item.width === null || item.height === null) return true;
        if (needsDisplayCopy(item.mimeType) && item.displaySizeBytes === null) return true;
        const keys = [thumbnailKey(item.storageKey!)];
        if (needsDisplayCopy(item.mimeType)) keys.push(displayKey(item.storageKey!));
        return !(await hasAll(storage, keys));
      },
    },
    { db, enqueue, now, graceMs },
  );
}

export function sweepMissingOcr({
  db,
  enqueue,
  now = new Date(),
  graceMs = SWEEP_GRACE_MS,
}: OcrSweepDeps) {
  return runSweep(
    {
      kind: "ocr",
      label: "OCR",
      conditions: [isNull(items.deletedAt), isNull(items.ocrAt), isNull(items.thumbnailError)],
    },
    { db, enqueue, now, graceMs },
  );
}
