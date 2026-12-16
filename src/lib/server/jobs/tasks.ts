import type { TaskList } from "graphile-worker";
import * as v from "valibot";
import { db } from "../db";
import { getStorage } from "../storage";
import { generateThumbnail, UnprocessableImageError } from "./thumbnail";
import { getOcr } from "../ocr";
import { recognizeItemText } from "./ocr";
import { hashImage } from "./hash-image";
import { HASH_TASK, OCR_TASK, repairThumbnail, SWEEP_TASK, THUMBNAIL_TASK } from "./queue";
import { sweepMissingThumbnails } from "./sweep";

const thumbnailPayload = v.object({ itemId: v.string() });

export const taskList: TaskList = {
  [THUMBNAIL_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) {
      console.error(`Dropping ${THUMBNAIL_TASK} job with an invalid payload`, payload);
      return;
    }
    const { itemId } = parsed.output;
    try {
      const made = await generateThumbnail(itemId, { db, storage: getStorage() });
      if (!made)
        console.error(
          `Dropping ${THUMBNAIL_TASK} job for ${itemId}: invalid id, unknown item or not an image`,
        );
    } catch (error) {
      if (!(error instanceof UnprocessableImageError)) throw error;
      console.error(`Giving up on thumbnail for ${itemId}, it will not be retried`, error);
    }
  },
  [SWEEP_TASK]: async () => {
    await sweepMissingThumbnails({ db, storage: getStorage(), enqueue: repairThumbnail });
  },
  [OCR_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) return;
    await recognizeItemText(parsed.output.itemId, { db, storage: getStorage(), ocr: getOcr() });
  },
  [HASH_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) return;
    await hashImage(parsed.output.itemId, { db, storage: getStorage() });
  },
};
