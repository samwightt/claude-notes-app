import { makeWorkerUtils, type WorkerUtils } from "graphile-worker";
import { getDatabaseConfig, getWorkerConfig } from "../config";

export const THUMBNAIL_TASK = "generate-thumbnail";
export const SWEEP_TASK = "sweep-thumbnails";
export const PURGE_INVITES_TASK = "purge-invites";
export const PURGE_TRASH_TASK = "purge-trash";
export const THUMBNAIL_MAX_ATTEMPTS = 5;
export const HASH_TASK = "hash-image";
export const HASH_MAX_ATTEMPTS = 5;
export const OCR_SWEEP_TASK = "sweep-ocr";
export const OCR_TASK = "recognize-text";
export const OCR_MAX_ATTEMPTS = 12;
export const FETCH_LINK_TASK = "fetch-link";
export const FETCH_LINK_MAX_ATTEMPTS = 5;

export interface ThumbnailPayload {
  itemId: string;
  userId: string;
}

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

export async function enqueueThumbnail(itemId: string, userId: string) {
  const payload: ThumbnailPayload = { itemId, userId };
  await (
    await getWorkerUtils()
  ).addJob(THUMBNAIL_TASK, payload, {
    jobKey: `${THUMBNAIL_TASK}:${itemId}`,
    maxAttempts: THUMBNAIL_MAX_ATTEMPTS,
  });
}

export async function enqueueHash(itemId: string, userId: string) {
  const payload: ThumbnailPayload = { itemId, userId };
  await (
    await getWorkerUtils()
  ).addJob(HASH_TASK, payload, {
    jobKey: `${HASH_TASK}:${itemId}`,
    maxAttempts: HASH_MAX_ATTEMPTS,
  });
}

export async function enqueueOcr(itemId: string, userId: string) {
  if (!getWorkerConfig().ocrUrl) return false;
  const payload: ThumbnailPayload = { itemId, userId };
  await (
    await getWorkerUtils()
  ).addJob(OCR_TASK, payload, {
    jobKey: `${OCR_TASK}:${itemId}`,
    maxAttempts: OCR_MAX_ATTEMPTS,
  });
  return true;
}

export async function enqueueFetchLink(itemId: string, userId: string) {
  const payload: ThumbnailPayload = { itemId, userId };
  await (
    await getWorkerUtils()
  ).addJob(FETCH_LINK_TASK, payload, {
    jobKey: `${FETCH_LINK_TASK}:${itemId}`,
    maxAttempts: FETCH_LINK_MAX_ATTEMPTS,
  });
}

async function hasLiveJob(jobKey: string) {
  const live = await (
    await getWorkerUtils()
  ).withPgClient((client) =>
    client.query(
      "select 1 from graphile_worker.jobs where key = $1 and (locked_at is not null or attempts < max_attempts)",
      [jobKey],
    ),
  );
  return Boolean(live.rowCount);
}

export async function repairThumbnail(itemId: string, userId: string) {
  if (await hasLiveJob(`${THUMBNAIL_TASK}:${itemId}`)) return false;
  await enqueueThumbnail(itemId, userId);
  return true;
}

export async function repairOcr(itemId: string, userId: string) {
  if (await hasLiveJob(`${OCR_TASK}:${itemId}`)) return false;
  return enqueueOcr(itemId, userId);
}
