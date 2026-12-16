import type { JobHelpers, TaskList } from "graphile-worker";
import * as v from "valibot";
import { db } from "../db";
import { getStorage } from "../storage";
import { UnprocessableImageError } from "../images/loader";
import { generateThumbnail } from "./thumbnail";
import { getWorkerConfig } from "../config";
import { getOcr } from "../ocr";
import { recognizeItemText } from "./ocr";
import { hashImage } from "./hash-image";
import { fetchLink } from "./fetch-link";
import { purgeInvites } from "../auth/purge-invites";
import { purgeSignInEvents } from "../auth/sign-in-activity";
import {
  BACKUP_TASK,
  FETCH_LINK_TASK,
  HASH_TASK,
  OCR_SWEEP_TASK,
  OCR_TASK,
  PURGE_INVITES_TASK,
  PURGE_SIGN_IN_EVENTS_TASK,
  PURGE_TRASH_TASK,
  repairOcr,
  repairThumbnail,
  SWEEP_TASK,
  THUMBNAIL_TASK,
} from "./queue";
import { jobPayload, type JobPayload } from "./payload";
import { runBackup } from "../backup/run";
import { purgeTrash } from "./purge-trash";
import { sweepSummary, trackRun } from "./runs";
import { sweepMissingOcr, sweepMissingThumbnails } from "./sweep";

function itemTask(
  name: string,
  handle: (payload: JobPayload, helpers: JobHelpers) => Promise<void>,
) {
  return async (payload: unknown, helpers: JobHelpers) => {
    const parsed = v.safeParse(jobPayload, payload);
    if (!parsed.success) {
      console.error(`Dropping ${name} job with an invalid payload`, payload);
      return;
    }
    await handle(parsed.output, helpers);
  };
}

function sweepTask(task: string, sweep: () => Promise<Parameters<typeof sweepSummary>[0]>) {
  return () => trackRun(db, task, async () => sweepSummary(await sweep()));
}

function purgeTask(task: string, noun: string, purge: () => Promise<number>) {
  return () =>
    trackRun(db, task, async () => {
      const removed = await purge();
      if (removed > 0) console.log(`Purged ${removed} ${noun}`);
      return `${removed} removed`;
    });
}

export const taskList: TaskList = {
  [THUMBNAIL_TASK]: itemTask(THUMBNAIL_TASK, async ({ itemId, userId }) => {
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
  }),
  [SWEEP_TASK]: sweepTask(SWEEP_TASK, () =>
    sweepMissingThumbnails({ db, storage: getStorage(), enqueue: repairThumbnail }),
  ),
  [OCR_TASK]: itemTask(OCR_TASK, async ({ itemId, userId }) => {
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
  }),
  [OCR_SWEEP_TASK]: async () => {
    if (!getWorkerConfig().ocrUrl) return;
    await sweepTask(OCR_SWEEP_TASK, () => sweepMissingOcr({ db, enqueue: repairOcr }))();
  },
  [BACKUP_TASK]: async () => {
    const { backupDir, backupKeepDays, databaseUrl } = getWorkerConfig();
    if (!backupDir) return;
    await trackRun(db, BACKUP_TASK, async () => {
      const { dump, files } = await runBackup({
        db,
        storage: getStorage(),
        databaseUrl,
        dir: backupDir,
        keepDays: backupKeepDays,
      });
      return `${dump}, ${files?.copied ?? 0} files copied`;
    });
  },
  [PURGE_SIGN_IN_EVENTS_TASK]: purgeTask(PURGE_SIGN_IN_EVENTS_TASK, "old sign-in events", () =>
    purgeSignInEvents(db),
  ),
  [PURGE_INVITES_TASK]: purgeTask(PURGE_INVITES_TASK, "old invites", () => purgeInvites(db)),
  [PURGE_TRASH_TASK]: purgeTask(PURGE_TRASH_TASK, "expired trashed images", () =>
    purgeTrash({ db, storage: getStorage() }),
  ),
  [HASH_TASK]: itemTask(HASH_TASK, async ({ itemId, userId }) => {
    await hashImage(itemId, userId, { db, storage: getStorage() });
  }),
  [FETCH_LINK_TASK]: itemTask(FETCH_LINK_TASK, async ({ itemId, userId }, helpers) => {
    const { attempts, max_attempts: maxAttempts } = helpers.job;
    await fetchLink(itemId, userId, {
      db,
      storage: getStorage(),
      finalAttempt: attempts >= maxAttempts,
    });
  }),
};
