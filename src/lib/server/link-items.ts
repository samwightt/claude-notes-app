import { library } from "./library";
import { normalizeLinkUrl } from "../link-url";
import type { Database } from "./db/types";

export async function saveLink(db: Database, userId: string, input: string) {
  const parsed = new URL(input);
  parsed.username = "";
  parsed.password = "";
  const url = parsed.href;
  const normalizedUrl = normalizeLinkUrl(url);
  const item = await library(db, userId).items.insert({
    kind: "link",
    url,
    normalizedUrl,
    title: parsed.hostname,
    fetchStatus: "pending",
  });
  return { id: item.id };
}
