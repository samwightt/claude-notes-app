import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import { displayKey, thumbnailKey } from "../storage/keys";
import { MAX_REPAIRS, RETRY_FAILED_AFTER_MS } from "./failures";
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
        thumbnailSizeBytes: 1,
        width: 1,
        height: 1,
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
    expect(result).toEqual({
      checked: 2,
      enqueued: 1,
      skipped: 0,
      failed: 0,
      abandoned: 0,
      retried: 0,
    });
  });

  it("re-enqueues items whose dimensions were never recorded so layouts can be backfilled", async () => {
    const { storage, enqueue, add, sweep } = await setup();
    const unmeasured = await add({ width: null, height: null });
    const measured = await add();
    for (const item of [unmeasured, measured]) {
      await storage.put(thumbnailKey(item.storageKey!), new Uint8Array([1]), "image/webp");
    }
    await sweep();
    expect(enqueue.mock.calls).toEqual([[unmeasured.id, "u1"]]);
  });

  it("re-enqueues items whose sizes were never recorded so usage can be backfilled", async () => {
    const { storage, enqueue, add, sweep } = await setup();
    const unsized = await add({ thumbnailSizeBytes: null });
    const heic = await add({
      mimeType: "image/heic",
      thumbnailSizeBytes: 1,
      displaySizeBytes: null,
    });
    const sized = await add();
    for (const item of [unsized, heic, sized]) {
      await storage.put(thumbnailKey(item.storageKey!), new Uint8Array([1]), "image/webp");
    }
    await storage.put(displayKey(heic.storageKey!), new Uint8Array([1]), "image/webp");

    await sweep();
    expect(enqueue.mock.calls.map(([id]) => id).sort()).toEqual([unsized.id, heic.id].sort());
  });

  it("repairs an item whose enqueue failed at upload", async () => {
    const { enqueue, add, sweep } = await setup();
    const item = await add();
    await sweep();
    expect(enqueue).toHaveBeenCalledWith(item.id, "u1");
  });

  it("wants the display copy of a HEIC too", async () => {
    const { storage, enqueue, add, sweep } = await setup();
    const heic = await add({ mimeType: "image/heic", displaySizeBytes: 1 });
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
    await db
      .update(items)
      .set({ thumbnailError: "corrupt", thumbnailErrorAt: now })
      .where(eq(items.id, bad.id));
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
    expect(result).toEqual({
      checked: 2,
      enqueued: 1,
      skipped: 0,
      failed: 1,
      abandoned: 0,
      retried: 0,
    });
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
    expect(await sweep()).toEqual({
      checked: 1,
      enqueued: 0,
      skipped: 1,
      failed: 0,
      abandoned: 0,
      retried: 0,
    });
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
    expect(result).toEqual({
      checked: 1,
      enqueued: 1,
      skipped: 0,
      failed: 0,
      abandoned: 0,
      retried: 0,
    });
  });

  it("leaves undecodable and trashed items alone", async () => {
    const { enqueue, add, sweep } = await ocrSetup();
    await add({ ocrError: "corrupt", ocrErrorAt: now });
    await add({ thumbnailError: "corrupt", thumbnailErrorAt: now });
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
    expect(await sweep()).toMatchObject({ enqueued: 1, failed: 1, abandoned: 0, retried: 0 });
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

describe("repair cap and retry", () => {
  beforeEach(() => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  const kinds = [
    {
      name: "thumbnail",
      error: "thumbnailError",
      errorAt: "thumbnailErrorAt",
      repairs: "thumbnailRepairs",
    },
    { name: "ocr", error: "ocrError", errorAt: "ocrErrorAt", repairs: "ocrRepairs" },
  ] as const;

  async function setupKind(kind: (typeof kinds)[number]) {
    const base = await setup();
    const sweep = () =>
      kind.name === "thumbnail"
        ? sweepMissingThumbnails({
            db: base.db,
            storage: base.storage,
            enqueue: base.enqueue,
            now,
          })
        : sweepMissingOcr({ db: base.db, enqueue: base.enqueue, now });
    const read = async (id: string) =>
      (await base.db.select().from(items).where(eq(items.id, id)))[0];
    return { ...base, sweep, read };
  }

  for (const kind of kinds) {
    describe(`${kind.name} sweep`, () => {
      it("counts each repair on the item", async () => {
        const { add, sweep, read } = await setupKind(kind);
        const item = await add();
        await sweep();
        expect((await read(item.id))[kind.repairs]).toBe(1);
      });

      it("does not count a repair whose job is still live", async () => {
        const { add, sweep, enqueue, read } = await setupKind(kind);
        const item = await add();
        enqueue.mockResolvedValue(false);
        await sweep();
        expect((await read(item.id))[kind.repairs]).toBe(0);
      });

      it("gives up once the item has used its repairs", async () => {
        const { add, sweep, enqueue, read } = await setupKind(kind);
        const item = await add({ [kind.repairs]: MAX_REPAIRS });
        const result = await sweep();
        expect(enqueue).not.toHaveBeenCalled();
        expect(result.abandoned).toBe(1);
        const saved = await read(item.id);
        expect(saved[kind.error]).toContain("gave up");
        expect(saved[kind.errorAt]).toEqual(now);

        const again = await sweep();
        expect(again).toMatchObject({ checked: 0, abandoned: 0 });
      });

      it("stops re-enqueueing an item after the cap across runs", async () => {
        const { add, sweep, enqueue } = await setupKind(kind);
        await add();
        for (let run = 0; run < MAX_REPAIRS + 3; run++) await sweep();
        expect(enqueue).toHaveBeenCalledTimes(MAX_REPAIRS);
      });

      it("clears an old transient failure so it is tried again", async () => {
        const { add, sweep, enqueue, read } = await setupKind(kind);
        const stale = new Date(now.getTime() - RETRY_FAILED_AFTER_MS - 1000);
        const item = await add({
          [kind.error]: "out of memory",
          [kind.errorAt]: stale,
          [kind.repairs]: MAX_REPAIRS,
        });
        const result = await sweep();
        expect(result.retried).toBe(1);
        expect(enqueue).toHaveBeenCalledWith(item.id, "u1");
        const saved = await read(item.id);
        expect(saved[kind.error]).toBeNull();
        expect(saved[kind.repairs]).toBe(1);
      });

      it("leaves a recent failure and a missing original alone", async () => {
        const { add, sweep, enqueue } = await setupKind(kind);
        await add({ [kind.error]: "out of memory", [kind.errorAt]: now });
        await add({
          [kind.error]: "original missing",
          [kind.errorAt]: new Date(now.getTime() - 100 * RETRY_FAILED_AFTER_MS),
        });
        const result = await sweep();
        expect(result.retried).toBe(0);
        expect(enqueue).not.toHaveBeenCalled();
      });

      it("retries old failures for every owner and treats a missing timestamp as old", async () => {
        const { db, add, sweep, read } = await setupKind(kind);
        await createTestUser(db, "u2");
        const mine = await add({ [kind.error]: "legacy" });
        const theirs = await add({
          userId: "u2",
          [kind.error]: "oom",
          [kind.errorAt]: new Date(now.getTime() - RETRY_FAILED_AFTER_MS - 1000),
        });
        expect((await sweep()).retried).toBe(2);
        expect((await read(mine.id))[kind.error]).toBeNull();
        expect((await read(theirs.id))[kind.error]).toBeNull();
      });

      it("keeps going when checking or enqueueing throws, without burning a repair", async () => {
        const { add, sweep, enqueue, read } = await setupKind(kind);
        const item = await add();
        enqueue.mockRejectedValueOnce(new Error("down"));
        expect((await sweep()).failed).toBe(1);
        expect((await read(item.id))[kind.repairs]).toBe(0);
      });

      it("gives up only on the item that used its repairs, whoever owns it", async () => {
        const { db, add, sweep, read } = await setupKind(kind);
        await createTestUser(db, "u2");
        const spent = await add({ userId: "u2", [kind.repairs]: MAX_REPAIRS });
        const fresh = await add();
        await sweep();
        expect((await read(spent.id))[kind.error]).toContain("gave up");
        expect((await read(fresh.id))[kind.error]).toBeNull();
      });
    });
  }

  it("counts a storage check that throws as failed and carries on", async () => {
    const { db, storage, add, enqueue } = await setup();
    await add();
    vi.spyOn(storage, "exists").mockRejectedValue(new Error("storage down"));
    const result = await sweepMissingThumbnails({ db, storage, enqueue, now });
    expect(result).toMatchObject({ failed: 1, enqueued: 0 });
  });

  it("does not give up on an item whose thumbnail already exists", async () => {
    const { db, storage, add, enqueue } = await setup();
    const done = await add({ thumbnailRepairs: MAX_REPAIRS });
    await storage.put(thumbnailKey(done.storageKey!), new Uint8Array([1]), "image/webp");
    const result = await sweepMissingThumbnails({ db, storage, enqueue, now });
    expect(result.abandoned).toBe(0);
  });
});
