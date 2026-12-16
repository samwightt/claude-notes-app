import { enqueueHash, enqueueOcr, enqueueThumbnail } from "./queue";

async function attempt(label: string, itemId: string, enqueue: () => Promise<unknown>) {
  await enqueue().catch((cause: unknown) => {
    console.error(`Could not enqueue ${label} for ${itemId}`, cause);
  });
}

export async function enqueueImageJobs(itemId: string, userId: string) {
  await attempt("thumbnail", itemId, () => enqueueThumbnail(itemId, userId));
  await attempt("OCR", itemId, () => enqueueOcr(itemId, userId));
  await attempt("hashing", itemId, () => enqueueHash(itemId, userId));
}
