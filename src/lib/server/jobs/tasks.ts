import type { TaskList } from "graphile-worker";
import * as v from "valibot";
import { db } from "../db";
import { getStorage } from "../storage";
import { generateThumbnail, UnprocessableImageError } from "./thumbnail";
import { getWorkerConfig } from "../config";
import { getOcr } from "../ocr";
import { recognizeItemText } from "./ocr";
import { hashImage } from "./hash-image";
import { fetchLink } from "./fetch-link";
import { purgeInvites } from "../auth/purge-invites";
import {
  FETCH_LINK_TASK,
  HASH_TASK,
  OCR_SWEEP_TASK,
  OCR_TASK,
  PURGE_INVITES_TASK,
  PURGE_TRASH_TASK,
  repairOcr,
  repairThumbnail,
  SWEEP_TASK,
  THUMBNAIL_TASK,
} from "./queue";
import { purgeTrash } from "./purge-trash";
import { sweepMissingOcr, sweepMissingThumbnails } from "./sweep";

const thumbnailPayload = v.object({ itemId: v.string(), userId: v.string() });

export const taskList: TaskList = {
  [THUMBNAIL_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) {
      console.error(`Dropping ${THUMBNAIL_TASK} job with an invalid payload`, payload);
      return;
    }
    const { itemId, userId } = parsed.output;
    try {
      const made = await generateThumbnail(itemId, userId, { db, storage: getStorage() });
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
    if (!parsed.success) {
      console.error(`Dropping ${OCR_TASK} job with an invalid payload`, payload);
      return;
    }
    const { itemId, userId } = parsed.output;
    if (!getWorkerConfig().ocrUrl) {
      console.warn(`Dropping ${OCR_TASK} job for ${itemId}: OCR_URL is not set`);
      return;
    }
    try {
      await recognizeItemText(itemId, userId, { db, storage: getStorage(), ocr: getOcr() });
    } catch (error) {
      if (!(error instanceof UnprocessableImageError)) throw error;
      console.error(`Giving up on OCR for ${itemId}, it will not be retried`, error);
    }
  },
  [OCR_SWEEP_TASK]: async () => {
    if (!getWorkerConfig().ocrUrl) return;
    await sweepMissingOcr({ db, enqueue: repairOcr });
  },
  [PURGE_INVITES_TASK]: async () => {
    const removed = await purgeInvites(db);
    if (removed > 0) console.log(`Purged ${removed} old invites`);
  },
  [PURGE_TRASH_TASK]: async () => {
    const removed = await purgeTrash({ db, storage: getStorage() });
    if (removed > 0) console.log(`Purged ${removed} expired trashed images`);
  },
  [HASH_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) return;
    await hashImage(parsed.output.itemId, parsed.output.userId, { db, storage: getStorage() });
  },
  [FETCH_LINK_TASK]: async (payload, helpers) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) {
      console.error(`Dropping ${FETCH_LINK_TASK} job with an invalid payload`, payload);
      return;
    }
    const { itemId, userId } = parsed.output;
    const { attempts, max_attempts: maxAttempts } = helpers.job;
    await fetchLink(itemId, userId, {
      db,
      storage: getStorage(),
      finalAttempt: attempts >= maxAttempts,
    });
  },
};
