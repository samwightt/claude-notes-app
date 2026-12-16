import { makeWorkerUtils, type WorkerUtils } from "graphile-worker";
import { getDatabaseConfig, getWorkerConfig } from "../config";
import type { JobPayload } from "./payload";

export const THUMBNAIL_TASK = "generate-thumbnail";
export const SWEEP_TASK = "sweep-thumbnails";
export const PURGE_INVITES_TASK = "purge-invites";
export const PURGE_DEVICE_LINKS_TASK = "purge-device-links";
export const PURGE_SIGN_IN_EVENTS_TASK = "purge-sign-in-events";
export const PURGE_TRASH_TASK = "purge-trash";
export const THUMBNAIL_MAX_ATTEMPTS = 5;
export const HASH_TASK = "hash-image";
export const HASH_MAX_ATTEMPTS = 5;
export const OCR_SWEEP_TASK = "sweep-ocr";
export const OCR_TASK = "recognize-text";
export const OCR_MAX_ATTEMPTS = 12;
export const FETCH_LINK_TASK = "fetch-link";
export const FETCH_LINK_MAX_ATTEMPTS = 5;

let utils: Promise<WorkerUtils> | undefined;

function getWorkerUtils() {
  utils ??= makeWorkerUtils({ connectionString: getDatabaseConfig().databaseUrl }).catch(
    (error) => {
      utils = undefined;
      throw error;
    },
  );
  return utils;
}

function enqueuer(task: string, maxAttempts: number) {
  return async (itemId: string, userId: string) => {
    const payload: JobPayload = { itemId, userId };
    await (
      await getWorkerUtils()
    ).addJob(task, payload, { jobKey: `${task}:${itemId}`, maxAttempts });
  };
}

export const enqueueThumbnail = enqueuer(THUMBNAIL_TASK, THUMBNAIL_MAX_ATTEMPTS);
export const enqueueHash = enqueuer(HASH_TASK, HASH_MAX_ATTEMPTS);
const addOcrJob = enqueuer(OCR_TASK, OCR_MAX_ATTEMPTS);
export const enqueueFetchLink = enqueuer(FETCH_LINK_TASK, FETCH_LINK_MAX_ATTEMPTS);

export async function enqueueOcr(itemId: string, userId: string) {
  if (!getWorkerConfig().ocrUrl) return false;
  await addOcrJob(itemId, userId);
  return true;
}

export interface JobQueryClient {
  query(text: string, values: unknown[]): Promise<{ rows: unknown[] }>;
}

export async function hasLiveJob(client: JobQueryClient, jobKey: string) {
  const live = await client.query(
    "select 1 from graphile_worker.jobs where key = $1 and (locked_at is not null or attempts < max_attempts)",
    [jobKey],
  );
  return live.rows.length > 0;
}

function repairer<T>(task: string, enqueue: (itemId: string, userId: string) => Promise<T>) {
  return async (itemId: string, userId: string) => {
    const jobKey = `${task}:${itemId}`;
    if (await (await getWorkerUtils()).withPgClient((client) => hasLiveJob(client, jobKey)))
      return false;
    return enqueue(itemId, userId);
  };
}

export const repairThumbnail = repairer(THUMBNAIL_TASK, async (itemId, userId) => {
  await enqueueThumbnail(itemId, userId);
  return true;
});

export const repairOcr = repairer(OCR_TASK, enqueueOcr);
