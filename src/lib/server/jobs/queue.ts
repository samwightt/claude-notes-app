import { makeWorkerUtils, type WorkerUtils } from "graphile-worker";

export const THUMBNAIL_TASK = "generate-thumbnail";
export const THUMBNAIL_MAX_ATTEMPTS = 5;

export interface ThumbnailPayload {
  itemId: string;
}

let utils: Promise<WorkerUtils> | undefined;

function getWorkerUtils() {
  utils ??= makeWorkerUtils({ connectionString: process.env.DATABASE_URL }).catch((error) => {
    utils = undefined;
    throw error;
  });
  return utils;
}

export async function enqueueThumbnail(itemId: string) {
  const payload: ThumbnailPayload = { itemId };
  await (
    await getWorkerUtils()
  ).addJob(THUMBNAIL_TASK, payload, {
    jobKey: `${THUMBNAIL_TASK}:${itemId}`,
    maxAttempts: THUMBNAIL_MAX_ATTEMPTS,
  });
}
