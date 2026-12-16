import { and, eq, isNotNull, or } from "drizzle-orm";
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
import { countUserJobs, exhaustedUserJobs, workerTablesExist } from "./worker-tables";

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

export async function jobCounts(db: Database, userId: string): Promise<TaskCounts[]> {
  const rows = (await workerTablesExist(db)) ? await countUserJobs(db, userId) : [];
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

const nameOf = (item: typeof items.$inferSelect) => item.title ?? item.originalName ?? item.url;

type Item = typeof items.$inferSelect;
interface Found {
  failure: FailedItem;
  item: Item;
}

async function findFailures(db: Database, userId: string): Promise<Found[]> {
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
  const found: Found[] = [];
  for (const item of rows) {
    const base = { itemId: item.id, name: nameOf(item) };
    if (item.thumbnailError)
      found.push({
        item,
        failure: {
          ...base,
          kind: "thumbnail",
          error: item.thumbnailError,
          at: item.thumbnailErrorAt,
        },
      });
    if (item.ocrError)
      found.push({
        item,
        failure: { ...base, kind: "ocr", error: item.ocrError, at: item.ocrErrorAt },
      });
    if (item.fetchStatus === "failed")
      found.push({
        item,
        failure: {
          ...base,
          kind: "link",
          error: item.fetchError ?? "unknown error",
          at: item.fetchedAt,
        },
      });
  }
  const hashes = (await workerTablesExist(db))
    ? await exhaustedUserJobs(db, HASH_TASK, userId)
    : [];
  const hashed = await owned.items.findLive(hashes.map((hash) => hash.itemId));
  for (const hash of hashes) {
    const item = hashed.find((candidate) => candidate.id === hash.itemId);
    if (!item) continue;
    found.push({
      item,
      failure: {
        itemId: item.id,
        kind: "hash",
        name: nameOf(item),
        error: hash.error ?? "unknown error",
        at: hash.at ? new Date(hash.at) : null,
      },
    });
  }
  return found;
}

export async function listFailures(db: Database, userId: string): Promise<FailedItem[]> {
  return (await findFailures(db, userId)).map(({ failure }) => failure);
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

async function retryLoaded(
  db: Database,
  userId: string,
  item: Item,
  kind: Exclude<RetryKind, "link">,
  deps: RetryDeps,
) {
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

function retryFound(db: Database, userId: string, { failure, item }: Found, deps: RetryDeps) {
  return failure.kind === "link"
    ? requestRefetch(item.id, userId, { db, enqueue: deps.link })
    : retryLoaded(db, userId, item, failure.kind, deps);
}

export async function retryItem(
  db: Database,
  userId: string,
  itemId: string,
  kind: RetryKind,
  deps: RetryDeps = defaultRetryDeps,
) {
  if (kind === "link") return requestRefetch(itemId, userId, { db, enqueue: deps.link });
  const item = await library(db, userId).items.find(itemId);
  if (!item || item.deletedAt) return false;
  return retryLoaded(db, userId, item, kind, deps);
}

export async function retryAll(db: Database, userId: string, deps: RetryDeps = defaultRetryDeps) {
  const results = await Promise.all(
    (await findFailures(db, userId)).map((found) => retryFound(db, userId, found, deps)),
  );
  return results.filter(Boolean).length;
}
