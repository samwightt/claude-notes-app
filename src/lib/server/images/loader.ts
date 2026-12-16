import type { Database } from "../db/types";
import { library } from "../library";
import type { ObjectStorage } from "../storage";

export interface ImageJobDeps {
  db: Database;
  storage: ObjectStorage;
}

export class UnprocessableImageError extends Error {
  constructor(
    readonly itemId: string,
    reason: string,
  ) {
    super(`Item ${itemId} cannot be processed: ${reason}`);
    this.name = "UnprocessableImageError";
  }
}

export async function readAll(body: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function loadImageItem(itemId: string, userId: string, { db }: ImageJobDeps) {
  const item = await library(db, userId).items.find(itemId);
  if (!item || item.kind !== "image" || !item.storageKey) return undefined;
  return { item, storageKey: item.storageKey };
}

export async function loadOriginal(itemId: string, userId: string, deps: ImageJobDeps) {
  const loaded = await loadImageItem(itemId, userId, deps);
  if (!loaded) return undefined;
  const original = await deps.storage.get(loaded.storageKey);
  return { ...loaded, original };
}
