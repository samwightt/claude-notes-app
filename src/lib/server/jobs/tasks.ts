import type { TaskList } from "graphile-worker";
import { db } from "../db";
import { getStorage } from "../storage";
import { generateThumbnail } from "./thumbnail";
import { THUMBNAIL_TASK, type ThumbnailPayload } from "./queue";

export const taskList: TaskList = {
  [THUMBNAIL_TASK]: async (payload) => {
    await generateThumbnail((payload as ThumbnailPayload).itemId, { db, storage: getStorage() });
  },
};
