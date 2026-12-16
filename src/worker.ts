import { run } from "graphile-worker";
import { getDatabaseConfig, getWorkerConfig } from "./lib/server/config";
import { db } from "./lib/server/db";
import { enqueueMissingHashes } from "./lib/server/jobs/hash-image";
import {
  BACKUP_TASK,
  enqueueHash,
  OCR_SWEEP_TASK,
  PURGE_INVITES_TASK,
  PURGE_SIGN_IN_EVENTS_TASK,
  PURGE_TRASH_TASK,
  SWEEP_TASK,
} from "./lib/server/jobs/queue";
import { taskList } from "./lib/server/jobs/tasks";

const { backupDir } = getWorkerConfig();
const backupCron = backupDir ? `\n41 3 * * * ${BACKUP_TASK}` : "";

const runner = await run({
  connectionString: getDatabaseConfig().databaseUrl,
  concurrency: 2,
  taskList,
  crontab: `*/15 * * * * ${SWEEP_TASK}\n*/15 * * * * ${OCR_SWEEP_TASK}\n17 3 * * * ${PURGE_INVITES_TASK}\n23 3 * * * ${PURGE_SIGN_IN_EVENTS_TASK}\n29 3 * * * ${PURGE_TRASH_TASK}${backupCron}`,
});

try {
  const queued = await enqueueMissingHashes(db, enqueueHash);
  if (queued > 0) console.log(`Queued ${queued} images for duplicate hashing`);
} catch (error) {
  console.error("Could not queue duplicate hashing backfill", error);
}

await runner.promise;
