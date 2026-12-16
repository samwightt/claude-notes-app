import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { isNotNull } from "drizzle-orm";
import { items } from "../db/schema";
import type { Database } from "../db/types";
import type { ObjectStorage } from "../storage";

export interface FileBackupResult {
  copied: number;
  skipped: number;
  failed: { key: string; reason: string }[];
}

function backupPath(dir: string, key: string) {
  const root = resolve(dir, "files");
  const path = resolve(root, key);
  if (!path.startsWith(root + sep)) throw new Error(`Unsafe storage key ${key}`);
  return path;
}

async function exists(path: string) {
  return stat(path).then(
    () => true,
    () => false,
  );
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}

export async function copyOriginals({
  db,
  storage,
  dir,
}: {
  db: Database;
  storage: ObjectStorage;
  dir: string;
}): Promise<FileBackupResult> {
  const rows = await db
    .select({ key: items.storageKey })
    .from(items)
    .where(isNotNull(items.storageKey));
  const result: FileBackupResult = { copied: 0, skipped: 0, failed: [] };
  for (const { key } of rows) {
    let partial: string | undefined;
    try {
      const path = backupPath(dir, key!);
      partial = `${path}.partial`;
      if (await exists(path)) {
        result.skipped++;
        continue;
      }
      const object = await storage.get(key!);
      if (!object) throw new Error("not found in storage");
      await mkdir(dirname(path), { recursive: true });
      await writeFile(partial, new Uint8Array(await new Response(object.body).arrayBuffer()));
      await rename(partial, path);
      result.copied++;
    } catch (error) {
      result.failed.push({ key: key!, reason: describe(error) });
      if (partial) await rm(partial, { force: true });
    }
  }
  return result;
}

export async function restoreOriginals({
  db,
  storage,
  dir,
}: {
  db: Database;
  storage: ObjectStorage;
  dir: string;
}) {
  const rows = await db
    .select({ key: items.storageKey, mimeType: items.mimeType })
    .from(items)
    .where(isNotNull(items.storageKey));
  const result = {
    restored: 0,
    present: 0,
    missing: [] as string[],
    failed: [] as { key: string; reason: string }[],
  };
  for (const { key, mimeType } of rows) {
    try {
      if (await storage.exists(key!)) {
        result.present++;
        continue;
      }
      const path = backupPath(dir, key!);
      if (!(await exists(path))) {
        result.missing.push(key!);
        continue;
      }
      await storage.put(key!, new Uint8Array(await readFile(path)), mimeType ?? undefined);
      result.restored++;
    } catch (error) {
      result.failed.push({ key: key!, reason: describe(error) });
    }
  }
  return result;
}
