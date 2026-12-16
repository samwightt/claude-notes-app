import { enqueueFetchLink } from "./jobs/queue";
import { library } from "./library";
import { assertWithinQuota } from "./quota";
import { parseLinkUrl } from "../link-url";
import type { Database } from "./db/types";

async function saveLink(db: Database, userId: string, input: string) {
  await assertWithinQuota(db, userId);
  const { url, normalizedUrl, host } = parseLinkUrl(input);
  const item = await library(db, userId).items.insert({
    kind: "link",
    url,
    normalizedUrl,
    title: host,
    fetchStatus: "pending",
  });
  return { id: item.id };
}

export async function createLink(db: Database, userId: string, input: string) {
  const { id } = await saveLink(db, userId, input);
  const queued = await enqueueFetchLink(id, userId).then(
    () => true,
    (error: unknown) => {
      console.error(`Could not queue the fetch for link ${id}`, error);
      return false;
    },
  );
  return { id, queued };
}
