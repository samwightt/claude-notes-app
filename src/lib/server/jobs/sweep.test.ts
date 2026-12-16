import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import { displayKey, thumbnailKey } from "./keys";
import { sweepMissingOcr, sweepMissingThumbnails } from "./sweep";

const old = new Date("2026-01-01T00:00:00Z");
const now = new Date("2026-01-01T01:00:00Z");

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  const enqueue = vi.fn<(id: string, userId: string) => Promise<boolean>>().mockResolvedValue(true);
  async function add(values: Partial<typeof items.$inferInsert> = {}) {
    const [item] = await db
      .insert(items)
      .values({
        userId: "u1",
        kind: "image",
        ...imageFile(`k/${crypto.randomUUID()}`),
        createdAt: old,
        ...values,
      })
      .returning();
    return item;
  }
  return {
    db,
    storage,
    enqueue,
    add,
    sweep: () => sweepMissingThumbnails({ db, storage, enqueue, now }),
  };
}

describe("sweepMissingThumbnails", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("enqueues only image items that lack a thumbnail", async () => {
    const { storage, enqueue, add, sweep } = await setup();
    const missing = await add();
    const done = await add();
    await storage.put(thumbnailKey(done.storageKey!), new Uint8Array([1]), "image/webp");
    await add({ kind: "note", storageKey: null });

    const result = await sweep();
    expect(enqueue.mock.calls).toEqual([[missing.id, "u1"]]);
    expect(result).toEqual({ checked: 2, enqueued: 1, skipped: 0, failed: 0 });
  });

  it("repairs an item whose enqueue failed at upload", async () => {
    const { enqueue, add, sweep } = await setup();
    const item = await add();
    await sweep();
    expect(enqueue).toHaveBeenCalledWith(item.id, "u1");
  });

  it("wants the display copy of a HEIC too", async () => {
    const { storage, enqueue, add, sweep } = await setup();
    const heic = await add({ mimeType: "image/heic" });
    await storage.put(thumbnailKey(heic.storageKey!), new Uint8Array([1]), "image/webp");
    await sweep();
    expect(enqueue).toHaveBeenCalledWith(heic.id, "u1");

    enqueue.mockClear();
    await storage.put(displayKey(heic.storageKey!), new Uint8Array([1]), "image/webp");
    await sweep();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("leaves items that failed permanently alone", async () => {
    const { db, enqueue, add, sweep } = await setup();
    const bad = await add();
    await db.update(items).set({ thumbnailError: "corrupt" }).where(eq(items.id, bad.id));
    await sweep();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("skips items young enough that their upload job may still be running", async () => {
    const { enqueue, add, sweep } = await setup();
    await add({ createdAt: new Date(now.getTime() - 30_000) });
    await sweep();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("logs and keeps going when an enqueue fails", async () => {
    const { enqueue, add, sweep } = await setup();
    const a = await add();
    const b = await add();
    enqueue.mockRejectedValueOnce(new Error("down"));
    const result = await sweep();
    expect(result).toEqual({ checked: 2, enqueued: 1, skipped: 0, failed: 1 });
    expect(enqueue).toHaveBeenCalledTimes(2);
    expect(console.error).toHaveBeenCalledWith(
      expect.stringMatching(new RegExp(`${a.id}|${b.id}`)),
      expect.any(Error),
    );
  });

  it("counts items whose job is still live as skipped", async () => {
    const { enqueue, add, sweep } = await setup();
    await add();
    enqueue.mockResolvedValue(false);
    expect(await sweep()).toEqual({ checked: 1, enqueued: 0, skipped: 1, failed: 0 });
  });

  it("works through more items than one batch", async () => {
    const { enqueue, add, sweep } = await setup();
    for (let i = 0; i < 205; i++) await add();
    const result = await sweep();
    expect(result.enqueued).toBe(205);
    expect(new Set(enqueue.mock.calls.map(([id]) => id)).size).toBe(205);
  });

  it("enqueues each item with its own owner", async () => {
    const { db, enqueue, add, sweep } = await setup();
    await createTestUser(db, "u2");
    const mine = await add();
    const theirs = await add({ userId: "u2" });
    await sweep();
    expect(enqueue).toHaveBeenCalledWith(mine.id, "u1");
    expect(enqueue).toHaveBeenCalledWith(theirs.id, "u2");
  });
});

describe("sweepMissingOcr", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  async function ocrSetup() {
    const base = await setup();
    return {
      ...base,
      sweep: () => sweepMissingOcr({ db: base.db, enqueue: base.enqueue, now }),
    };
  }

  it("enqueues only image items that have no OCR yet", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    const missing = await add();
    await add({ ocrAt: old, ocrText: "" });
    await add({ kind: "note", storageKey: null });

    const result = await sweep();
    expect(enqueue.mock.calls).toEqual([[missing.id, "u1"]]);
    expect(result).toEqual({ checked: 1, enqueued: 1, skipped: 0, failed: 0 });
  });

  it("leaves undecodable and trashed items alone", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    await add({ ocrError: "corrupt" });
    await add({ thumbnailError: "corrupt" });
    await add({ deletedAt: old });
    await sweep();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("skips items young enough that their upload job may still be running", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    await add({ createdAt: new Date(now.getTime() - 30_000) });
    await sweep();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it("counts items whose job is still live as skipped", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    await add();
    enqueue.mockResolvedValue(false);
    expect(await sweep()).toMatchObject({ enqueued: 0, skipped: 1 });
  });

  it("logs and keeps going when an enqueue fails", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    await add();
    await add();
    enqueue.mockRejectedValueOnce(new Error("down"));
    expect(await sweep()).toMatchObject({ enqueued: 1, failed: 1 });
    expect(console.error).toHaveBeenCalled();
  });

  it("works through more items than one batch", async () => {
    const { add, sweep } = await ocrSetup();
    for (let i = 0; i < 205; i++) await add();
    expect((await sweep()).enqueued).toBe(205);
  });

  it("enqueues each item with its own owner and never touches other users' state", async () => {
    const { db, enqueue, add, sweep } = await ocrSetup();
    await createTestUser(db, "u2");
    const mine = await add();
    const theirs = await add({ userId: "u2" });
    await sweep();
    expect(enqueue).toHaveBeenCalledWith(mine.id, "u1");
    expect(enqueue).toHaveBeenCalledWith(theirs.id, "u2");
    expect(enqueue).toHaveBeenCalledTimes(2);
  });
});
