import type { TaskList } from "graphile-worker";
import * as v from "valibot";
import { db } from "../db";
import { getStorage } from "../storage";
import { generateThumbnail } from "./thumbnail";
import { THUMBNAIL_TASK } from "./queue";

const thumbnailPayload = v.object({ itemId: v.string() });

export const taskList: TaskList = {
  [THUMBNAIL_TASK]: async (payload) => {
    const parsed = v.safeParse(thumbnailPayload, payload);
    if (!parsed.success) return;
    await generateThumbnail(parsed.output.itemId, { db, storage: getStorage() });
  },
};
