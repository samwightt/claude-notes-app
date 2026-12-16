import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import type { RunCommand } from "./database";
import { runBackup } from "./run";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "backup-"));
  vi.spyOn(console, "log").mockImplementation(() => {});
});

afterEach(() => rm(dir, { recursive: true, force: true }));

const okDump: RunCommand = async (_c, args) => {
  await writeFile(args.find((a) => a.startsWith("--file="))!.slice(7), "dump");
  return { code: 0, stderr: "" };
};

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  await storage.put("originals/a", new Uint8Array([1]), "image/png");
  await db
    .insert(items)
    .values({ userId: "u1", kind: "image", storageKey: "originals/a", mimeType: "image/png" });
  return { db, storage };
}

describe("runBackup", () => {
  it("dumps the database and copies the originals", async () => {
    const { db, storage } = await setup();
    const result = await runBackup({
      db,
      storage,
      databaseUrl: "postgres://x",
      dir,
      keepDays: 14,
      run: okDump,
    });
    expect(result.files?.copied).toBe(1);
    expect(await readdir(join(dir, "db"))).toEqual([result.dump]);
    expect(await readdir(join(dir, "files/originals"))).toEqual(["a"]);
  });

  it("still copies files when the dump fails, then fails loudly", async () => {
    const { db, storage } = await setup();
    await expect(
      runBackup({
        db,
        storage,
        databaseUrl: "postgres://x",
        dir,
        keepDays: 14,
        run: async () => ({ code: 1, stderr: "no pg" }),
      }),
    ).rejects.toThrow("Backup incomplete: database dump failed: pg_dump exited with 1: no pg");
    expect(await readdir(join(dir, "files/originals"))).toEqual(["a"]);
  });

  it("fails when a file cannot be copied", async () => {
    const { db, storage } = await setup();
    await storage.delete("originals/a");
    await expect(
      runBackup({ db, storage, databaseUrl: "postgres://x", dir, keepDays: 14, run: okDump }),
    ).rejects.toThrow("1 files not copied (first: originals/a: not found in storage)");
  });
});
