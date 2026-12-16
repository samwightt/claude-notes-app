import { publicReason } from "./public-error";
import { eq, sql } from "drizzle-orm";
import { items } from "../db/schema";
import { openImage } from "../images/decode";
import { linkHost } from "../../link-url";
import { library } from "../library";
import { extractMetadata } from "../link-metadata";
import { fetchPage, FetchError, type FetchResult } from "../safe-fetch";
import type { ImageJobDeps } from "../images/loader";
import { linkFaviconKey, linkImageKey } from "../storage/keys";

export const LINK_IMAGE_SIZE = 1280;
export const LINK_FAVICON_SIZE = 64;

export interface FetchLinkDeps extends ImageJobDeps {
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
    const permanent = error instanceof FetchError && !error.retryable;
    if (!permanent && !finalAttempt) throw error;
    await db
      .update(items)
      .set({
        fetchStatus: "failed",
        fetchError: publicReason(error),
        fetchedAt: new Date(),
      })
      .where(owned.items.owned(eq(items.id, item.id)));
    return "failed";
  }

  const metadata = extractMetadata(page.text ?? "", page.url);
  const [hasImage, hasFavicon] = await Promise.all([
    storeImage(fetch, storage, metadata.imageUrl, linkImageKey(item.id), LINK_IMAGE_SIZE),
    storeImage(fetch, storage, metadata.faviconUrl, linkFaviconKey(item.id), LINK_FAVICON_SIZE),
  ]);

  const updated = await db
    .update(items)
    .set({
      title: sql`coalesce(${items.title}, ${metadata.title ?? linkHost(page.url)})`,
      body: sql`coalesce(${items.body}, ${metadata.description})`,
      siteName: metadata.siteName,
      imageKey: hasImage ? linkImageKey(item.id) : item.imageKey,
      faviconKey: hasFavicon ? linkFaviconKey(item.id) : item.faviconKey,
      fetchStatus: "ready",
      fetchError: null,
      fetchedAt: new Date(),
    })
    .where(owned.items.owned(eq(items.id, item.id)))
    .returning({ id: items.id });
  if (updated.length === 0) {
    await Promise.all(
      [linkImageKey(item.id), linkFaviconKey(item.id)].map((key) => storage.delete(key)),
    );
    return "skipped";
  }
  return "ready";
}

export async function requestRefetch(
  itemId: string,
  userId: string,
  {
    db,
    enqueue,
  }: { db: ImageJobDeps["db"]; enqueue: (itemId: string, userId: string) => Promise<void> },
) {
  const owned = library(db, userId);
  const item = await owned.items.find(itemId);
  if (!item || item.kind !== "link" || item.deletedAt) return false;
  await db
    .update(items)
    .set({ fetchStatus: "pending", fetchError: null })
    .where(owned.items.owned(eq(items.id, item.id)));
  await enqueue(item.id, userId);
  return true;
}
