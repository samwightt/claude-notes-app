import type { Database } from "../db/types";
import type { ObjectStorage } from "../storage";
import { dumpDatabase, pruneDumps, type RunCommand } from "./database";
import { copyOriginals } from "./files";

export async function runBackup({
  db,
  storage,
  databaseUrl,
  dir,
  keepDays,
  now,
  run,
}: {
  db: Database;
  storage: ObjectStorage;
  databaseUrl: string;
  dir: string;
  keepDays: number;
  now?: Date;
  run?: RunCommand;
}) {
  const problems: string[] = [];
  let dump: string | undefined;
  let pruned: string[] = [];
  try {
    dump = await dumpDatabase({ databaseUrl, dir, now, run });
    pruned = await pruneDumps({ dir, keepDays, now });
  } catch (error) {
    problems.push(`database dump failed: ${error instanceof Error ? error.message : error}`);
  }
  const files = await copyOriginals({ db, storage, dir }).catch((error: unknown) => {
    problems.push(`file copy failed: ${error instanceof Error ? error.message : error}`);
    return undefined;
  });
  if (files && files.failed.length > 0) {
    const first = files.failed[0];
    problems.push(`${files.failed.length} files not copied (first: ${first.key}: ${first.reason})`);
  }
  if (problems.length > 0) throw new Error(`Backup incomplete: ${problems.join("; ")}`);
  console.log(
    `Backup done: ${dump}, ${pruned.length} old dumps pruned, ${files?.copied} files copied, ${files?.skipped} already present`,
  );
  return { dump, pruned, files };
}
