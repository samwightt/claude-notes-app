import { getConfig } from "./config";
import { library } from "./library";
import type { Executor } from "./db/types";

export class QuotaError extends Error {
  readonly status = 413;
}

export async function onQuotaError<T, R>(
  run: () => Promise<T>,
  handle: (error: QuotaError) => R,
): Promise<T | R> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof QuotaError) return handle(error);
    throw error;
  }
}

export async function assertWithinQuota(db: Executor, userId: string, addedBytes = 0) {
  const { maxItemsPerUser, maxStorageBytesPerUser } = getConfig().limits;
  const owned = library(db, userId);
  if ((await owned.itemCount()) >= maxItemsPerUser) {
    throw new QuotaError(`Your library is full (${maxItemsPerUser} items).`);
  }
  if (addedBytes > 0 && (await owned.usage()).totalBytes + addedBytes > maxStorageBytesPerUser) {
    throw new QuotaError("Your storage limit is reached.");
  }
}

export async function assertCanUseTag(db: Executor, userId: string, rawName: string) {
  const tags = library(db, userId).tags;
  if (await tags.hasName(rawName)) return;
  const { maxTagsPerUser } = getConfig().limits;
  if ((await tags.count()) >= maxTagsPerUser) {
    throw new QuotaError(`You already have ${maxTagsPerUser} tags.`);
  }
}
