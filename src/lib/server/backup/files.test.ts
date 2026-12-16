import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import { copyOriginals, restoreOriginals } from "./files";

let dir: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "backup-"));
});

afterEach(() => rm(dir, { recursive: true, force: true }));

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  await createTestUser(db, "u2");
  const storage = createMemoryStorage();
  const add = async (userId: string, key: string, bytes: number[], put = true) => {
    if (put) await storage.put(key, new Uint8Array(bytes), "image/png");
    await db
      .insert(items)
      .values({ userId, kind: "image", storageKey: key, mimeType: "image/png" });
  };
  return { db, storage, add };
}

describe("copyOriginals", () => {
  it("copies every user's originals, trashed ones included, and skips them next time", async () => {
    const { db, storage, add } = await setup();
    await add("u1", "originals/a", [1, 2]);
    await add("u2", "originals/b", [3]);
    const first = await copyOriginals({ db, storage, dir });
    expect(first).toEqual({ copied: 2, skipped: 0, failed: [] });
    expect([...(await readFile(join(dir, "files/originals/a")))]).toEqual([1, 2]);
    const second = await copyOriginals({ db, storage, dir });
    expect(second).toEqual({ copied: 0, skipped: 2, failed: [] });
  });

  it("reports a missing object and keeps copying the rest", async () => {
    const { db, storage, add } = await setup();
    await add("u1", "originals/gone", [1], false);
    await add("u1", "originals/ok", [2]);
    const result = await copyOriginals({ db, storage, dir });
    expect(result.copied).toBe(1);
    expect(result.failed).toEqual([{ key: "originals/gone", reason: "not found in storage" }]);
    await expect(stat(join(dir, "files/originals/gone.partial"))).rejects.toThrow(/ENOENT/);
  });

  it("refuses a storage key that would leave the backup directory", async () => {
    const { db, storage, add } = await setup();
    await add("u1", "../../escape", [1]);
    const result = await copyOriginals({ db, storage, dir });
    expect(result.copied).toBe(0);
    expect(result.failed[0].reason).toMatch(/Unsafe storage key/);
  });
});

describe("restoreOriginals", () => {
  it("puts back only what is missing from storage, with the stored content type", async () => {
    const { db, storage, add } = await setup();
    await add("u1", "originals/a", [1, 2]);
    await add("u1", "originals/b", [3]);
    await copyOriginals({ db, storage, dir });
    await storage.delete("originals/a");
    const result = await restoreOriginals({ db, storage, dir });
    expect(result).toEqual({ restored: 1, present: 1, missing: [], failed: [] });
    const restored = await storage.get("originals/a");
    expect(restored?.contentType).toBe("image/png");
    expect([...new Uint8Array(await new Response(restored!.body).arrayBuffer())]).toEqual([1, 2]);
  });

  it("lists items whose backup file is missing", async () => {
    const { db, storage, add } = await setup();
    await add("u1", "originals/x", [1], false);
    const result = await restoreOriginals({ db, storage, dir });
    expect(result.missing).toEqual(["originals/x"]);
  });
});
