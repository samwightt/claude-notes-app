import { and, eq, isNotNull, or, sql, type SQL } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { library } from "../library";
import { clearFailure } from "./failures";
import { requestRefetch } from "./fetch-link";
import {
  enqueueFetchLink,
  enqueueHash,
  enqueueOcr,
  enqueueThumbnail,
  FETCH_LINK_TASK,
  HASH_TASK,
  OCR_TASK,
  THUMBNAIL_TASK,
} from "./queue";

export const statusTasks = [
  { task: THUMBNAIL_TASK, label: "Thumbnails" },
  { task: OCR_TASK, label: "Text recognition" },
  { task: FETCH_LINK_TASK, label: "Link fetches" },
  { task: HASH_TASK, label: "Duplicate hashing" },
] as const;

export type RetryKind = "thumbnail" | "ocr" | "link" | "hash";
export const retryKinds: readonly RetryKind[] = ["thumbnail", "ocr", "link", "hash"];

export interface TaskCounts {
  task: string;
  label: string;
  queued: number;
  running: number;
  failed: number;
  exhausted: number;
}

async function rawRows<T>(db: Database, query: SQL) {
  const run = db.execute.bind(db) as (query: SQL) => Promise<{ rows: T[] }>;
  return (await run(query)).rows;
}

export async function jobCounts(db: Database, userId: string): Promise<TaskCounts[]> {
  const rows = await rawRows<Omit<TaskCounts, "label">>(
    db,
    sql`
    select t.identifier as task,
      count(*) filter (where j.locked_at is null and j.attempts < j.max_attempts and j.last_error is null)::int as queued,
      count(*) filter (where j.locked_at is not null)::int as running,
      count(*) filter (where j.locked_at is null and j.attempts < j.max_attempts and j.last_error is not null)::int as failed,
      count(*) filter (where j.locked_at is null and j.attempts >= j.max_attempts)::int as exhausted
    from graphile_worker._private_jobs j
    join graphile_worker._private_tasks t on t.id = j.task_id
    where j.payload->>'userId' = ${userId}
    group by t.identifier`,
  );
  return statusTasks.map(({ task, label }) => {
    const row = rows.find((candidate) => candidate.task === task);
    return {
      task,
      label,
      queued: row?.queued ?? 0,
      running: row?.running ?? 0,
      failed: row?.failed ?? 0,
      exhausted: row?.exhausted ?? 0,
    };
  });
}

export interface FailedItem {
  itemId: string;
  kind: RetryKind;
  name: string | null;
  error: string;
  at: Date | null;
}

async function exhaustedHashes(db: Database, userId: string) {
  return rawRows<{ itemId: string; error: string | null; at: string | Date | null }>(
    db,
    sql`
    select j.payload->>'itemId' as "itemId", j.last_error as error, j.updated_at as at
    from graphile_worker._private_jobs j
    join graphile_worker._private_tasks t on t.id = j.task_id
    where t.identifier = ${HASH_TASK} and j.payload->>'userId' = ${userId}
      and j.locked_at is null and j.attempts >= j.max_attempts`,
  );
}

const nameOf = (item: typeof items.$inferSelect) => item.title ?? item.originalName ?? item.url;

export async function listFailures(db: Database, userId: string): Promise<FailedItem[]> {
  const owned = library(db, userId);
  const rows = await db
    .select()
    .from(items)
    .where(
      owned.items.owned(
        and(
          owned.items.live,
          or(
            isNotNull(items.thumbnailError),
            isNotNull(items.ocrError),
            eq(items.fetchStatus, "failed"),
          ),
        ),
      ),
    );
  const failures: FailedItem[] = [];
  for (const item of rows) {
    const base = { itemId: item.id, name: nameOf(item) };
    if (item.thumbnailError)
      failures.push({
        ...base,
        kind: "thumbnail",
        error: item.thumbnailError,
        at: item.thumbnailErrorAt,
      });
    if (item.ocrError)
      failures.push({ ...base, kind: "ocr", error: item.ocrError, at: item.ocrErrorAt });
    if (item.fetchStatus === "failed")
      failures.push({
        ...base,
        kind: "link",
        error: item.fetchError ?? "unknown error",
        at: item.fetchedAt,
      });
  }
  for (const hash of await exhaustedHashes(db, userId)) {
    const item = await owned.items.find(hash.itemId);
    if (!item || item.deletedAt) continue;
    failures.push({
      itemId: item.id,
      kind: "hash",
      name: nameOf(item),
      error: hash.error ?? "unknown error",
      at: hash.at ? new Date(hash.at) : null,
    });
  }
  return failures;
}

export interface RetryDeps {
  thumbnail: (itemId: string, userId: string) => Promise<unknown>;
  ocr: (itemId: string, userId: string) => Promise<unknown>;
  link: (itemId: string, userId: string) => Promise<void>;
  hash: (itemId: string, userId: string) => Promise<unknown>;
}

export const defaultRetryDeps: RetryDeps = {
  thumbnail: enqueueThumbnail,
  ocr: enqueueOcr,
  link: enqueueFetchLink,
  hash: enqueueHash,
};

export async function retryItem(
  db: Database,
  userId: string,
  itemId: string,
  kind: RetryKind,
  deps: RetryDeps = defaultRetryDeps,
) {
  const item = await library(db, userId).items.find(itemId);
  if (!item || item.deletedAt) return false;
  if (kind === "link") return requestRefetch(item.id, userId, { db, enqueue: deps.link });
  if (item.kind !== "image") return false;
  if (kind === "hash") {
    await deps.hash(item.id, userId);
    return true;
  }
  if (kind === "ocr") {
    if ((await deps.ocr(item.id, userId)) === false) return false;
    await clearFailure(db, kind, item);
    return true;
  }
  await clearFailure(db, kind, item);
  await deps.thumbnail(item.id, userId);
  return true;
}

export async function retryAll(db: Database, userId: string, deps: RetryDeps = defaultRetryDeps) {
  let retried = 0;
  for (const failure of await listFailures(db, userId)) {
    if (await retryItem(db, userId, failure.itemId, failure.kind, deps)) retried++;
  }
  return retried;
}
