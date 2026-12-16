import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { openImage } from "../images/decode";
import { library } from "../library";
import { extractMetadata } from "../link-metadata";
import { fetchPage, FetchError, type FetchResult } from "../safe-fetch";
import type { ThumbnailDeps } from "./thumbnail";
import { linkFaviconKey, linkImageKey } from "./keys";

export const LINK_IMAGE_SIZE = 1280;
export const LINK_FAVICON_SIZE = 64;

export interface FetchLinkDeps extends ThumbnailDeps {
  fetch?: (url: string, options?: { kind?: "page" | "image" }) => Promise<FetchResult>;
  finalAttempt?: boolean;
}

export type FetchLinkOutcome = "ready" | "failed" | "skipped";

async function storeImage(
  fetch: NonNullable<FetchLinkDeps["fetch"]>,
  storage: FetchLinkDeps["storage"],
  url: string | null,
  key: string,
  size: number,
) {
  if (!url) return false;
  try {
    const result = await fetch(url, { kind: "image" });
    const webp = await (
      await openImage(result.body, null)
    )
      .resize(size, size, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    await storage.put(key, webp, "image/webp");
    return true;
  } catch (error) {
    console.error(`Could not store ${key} from ${url}`, error);
    return false;
  }
}

export async function fetchLink(
  itemId: string,
  userId: string,
  { db, storage, fetch = fetchPage, finalAttempt = true }: FetchLinkDeps,
): Promise<FetchLinkOutcome> {
  const owned = library(db, userId);
  const item = await owned.items.find(itemId);
  if (!item || item.kind !== "link" || !item.url) return "skipped";

  let page: FetchResult;
  try {
    page = await fetch(item.url, { kind: "page" });
  } catch (error) {
    if (!(error instanceof FetchError)) throw error;
    if (error.retryable && !finalAttempt) throw error;
    await db
      .update(items)
      .set({ fetchStatus: "failed", fetchError: error.message, fetchedAt: new Date() })
      .where(owned.items.owned(eq(items.id, item.id)));
    return "failed";
  }

  const metadata = extractMetadata(page.text ?? "", page.url);
  const [hasImage, hasFavicon] = await Promise.all([
    storeImage(fetch, storage, metadata.imageUrl, linkImageKey(item.id), LINK_IMAGE_SIZE),
    storeImage(fetch, storage, metadata.faviconUrl, linkFaviconKey(item.id), LINK_FAVICON_SIZE),
  ]);

  await db
    .update(items)
    .set({
      title: item.title ?? metadata.title ?? new URL(page.url).hostname,
      body: item.body ?? metadata.description,
      siteName: metadata.siteName,
      imageKey: hasImage ? linkImageKey(item.id) : item.imageKey,
      faviconKey: hasFavicon ? linkFaviconKey(item.id) : item.faviconKey,
      fetchStatus: "ready",
      fetchError: null,
      fetchedAt: new Date(),
    })
    .where(owned.items.owned(eq(items.id, item.id)));
  return "ready";
}

export async function requestRefetch(
  itemId: string,
  userId: string,
  {
    db,
    enqueue,
  }: { db: ThumbnailDeps["db"]; enqueue: (itemId: string, userId: string) => Promise<void> },
) {
  const owned = library(db, userId);
  const item = await owned.items.find(itemId);
  if (!item || item.kind !== "link") return false;
  await db
    .update(items)
    .set({ fetchStatus: "pending", fetchError: null })
    .where(owned.items.owned(eq(items.id, item.id)));
  await enqueue(item.id, userId);
  return true;
}
