import { library } from "./library";
import { normalizeLinkUrl } from "../link-url";
import type { Database } from "./db/types";

export async function saveLink(db: Database, userId: string, url: string) {
  const normalizedUrl = normalizeLinkUrl(url);
  const item = await library(db, userId).items.insert({
    kind: "link",
    url,
    normalizedUrl,
    title: new URL(url).hostname,
    fetchStatus: "pending",
  });
  return { id: item.id };
}
