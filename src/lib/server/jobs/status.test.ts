import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vite-plus/test";
import { items } from "../db/schema";
import {
  addTestJob,
  createTestDb,
  createTestUser,
  createWorkerTestDb,
  setTestJob,
} from "../db/test-helpers";
import { FETCH_LINK_TASK, HASH_TASK, OCR_TASK, THUMBNAIL_TASK } from "./queue";
import { jobCounts, listFailures, retryAll, retryItem, type RetryDeps } from "./status";

async function setup() {
  const db = await createWorkerTestDb();
  await createTestUser(db, "u1");
  await createTestUser(db, "u2");
  const image = async (userId: string, extra: Partial<typeof items.$inferInsert> = {}) =>
    (
      await db
        .insert(items)
        .values({
          userId,
          kind: "image",
          storageKey: `k-${crypto.randomUUID()}`,
          mimeType: "image/png",
          originalName: "photo.png",
          ...extra,
        })
        .returning()
    )[0];
  const deps = {
    thumbnail: vi.fn<RetryDeps["thumbnail"]>().mockResolvedValue(undefined),
    ocr: vi.fn<RetryDeps["ocr"]>().mockResolvedValue(true),
    link: vi.fn<RetryDeps["link"]>().mockResolvedValue(undefined),
    hash: vi.fn<RetryDeps["hash"]>().mockResolvedValue(undefined),
  };
  return { db, image, deps };
}

const byTask = (counts: Awaited<ReturnType<typeof jobCounts>>, task: string) =>
  counts.find((row) => row.task === task)!;

describe("jobCounts", () => {
  it("counts queued, running, failed and exhausted jobs per task against the real worker schema", async () => {
    const { db, image } = await setup();
    const [a, b, c, d, e] = await Promise.all([1, 2, 3, 4, 5].map(() => image("u1")));
    await addTestJob(db, THUMBNAIL_TASK, { itemId: a.id, userId: "u1" });
    await addTestJob(db, THUMBNAIL_TASK, { itemId: b.id, userId: "u1" });
    await setTestJob(db, `${THUMBNAIL_TASK}:${b.id}`, { locked: true, attempts: 1 });
    await addTestJob(db, THUMBNAIL_TASK, { itemId: c.id, userId: "u1" });
    await setTestJob(db, `${THUMBNAIL_TASK}:${c.id}`, { attempts: 2, lastError: "boom" });
    await addTestJob(db, THUMBNAIL_TASK, { itemId: d.id, userId: "u1" }, { maxAttempts: 2 });
    await setTestJob(db, `${THUMBNAIL_TASK}:${d.id}`, { attempts: 2, lastError: "dead" });
    await addTestJob(db, OCR_TASK, { itemId: e.id, userId: "u1" });

    const counts = await jobCounts(db, "u1");
    expect(byTask(counts, THUMBNAIL_TASK)).toMatchObject({
      label: "Thumbnails",
      queued: 1,
      running: 1,
      failed: 1,
      exhausted: 1,
    });
    expect(byTask(counts, OCR_TASK)).toMatchObject({ queued: 1, running: 0 });
    expect(byTask(counts, FETCH_LINK_TASK)).toMatchObject({ queued: 0, exhausted: 0 });
    expect(counts.map((row) => row.task)).toEqual([
      THUMBNAIL_TASK,
      OCR_TASK,
      FETCH_LINK_TASK,
      HASH_TASK,
    ]);
  });

  it("does not count another user's jobs", async () => {
    const { db, image } = await setup();
    const theirs = await image("u2");
    await addTestJob(db, THUMBNAIL_TASK, { itemId: theirs.id, userId: "u2" });
    const counts = await jobCounts(db, "u1");
    expect(counts.every((row) => row.queued + row.running + row.failed + row.exhausted === 0)).toBe(
      true,
    );
    expect(byTask(await jobCounts(db, "u2"), THUMBNAIL_TASK).queued).toBe(1);
  });
});

describe("listFailures", () => {
  it("lists thumbnail, OCR, link and exhausted hash failures with their errors", async () => {
    const { db, image } = await setup();
    await image("u1", { thumbnailError: "corrupt", thumbnailErrorAt: new Date("2026-01-01") });
    await image("u1", { ocrError: "ocr down" });
    const hashed = await image("u1");
    await addTestJob(db, HASH_TASK, { itemId: hashed.id, userId: "u1" }, { maxAttempts: 1 });
    await setTestJob(db, `${HASH_TASK}:${hashed.id}`, { attempts: 1, lastError: "no original" });
    await db.insert(items).values({
      userId: "u1",
      kind: "link",
      url: "https://example.com/",
      normalizedUrl: "https://example.com/",
      fetchStatus: "failed",
      fetchError: "HTTP 500",
    });

    const failures = await listFailures(db, "u1");
    expect(failures.map((f) => [f.kind, f.error]).sort()).toEqual([
      ["hash", "Unexpected error. See the server log."],
      ["link", "HTTP 500"],
      ["ocr", "ocr down"],
      ["thumbnail", "corrupt"],
    ]);
    expect(failures.find((f) => f.kind === "link")?.name).toBe("https://example.com/");
    expect(failures.find((f) => f.kind === "thumbnail")?.name).toBe("photo.png");
  });

  it("skips exhausted hash jobs for trashed items and other users' items", async () => {
    const { db, image } = await setup();
    const trashed = await image("u1", { deletedAt: new Date() });
    const theirs = await image("u2");
    for (const [item, userId] of [
      [trashed, "u1"],
      [theirs, "u1"],
    ] as const) {
      await addTestJob(db, HASH_TASK, { itemId: item.id, userId }, { maxAttempts: 1 });
      await setTestJob(db, `${HASH_TASK}:${item.id}`, { attempts: 1, lastError: "dead" });
    }
    expect(await listFailures(db, "u1")).toEqual([]);
  });

  it("hides other users' failures and trashed items", async () => {
    const { db, image } = await setup();
    await image("u2", { thumbnailError: "theirs" });
    await image("u1", { thumbnailError: "trashed", deletedAt: new Date() });
    expect(await listFailures(db, "u1")).toEqual([]);
  });
});

describe("retryItem", () => {
  it("clears a thumbnail failure and enqueues the job for the owner", async () => {
    const { db, image, deps } = await setup();
    const item = await image("u1", { thumbnailError: "corrupt", thumbnailRepairs: 3 });
    expect(await retryItem(db, "u1", item.id, "thumbnail", deps)).toBe(true);
    expect(deps.thumbnail).toHaveBeenCalledWith(item.id, "u1");
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect([row.thumbnailError, row.thumbnailRepairs]).toEqual([null, 0]);
  });

  it("re-queues OCR, hashing and link fetches", async () => {
    const { db, image, deps } = await setup();
    const item = await image("u1", { ocrError: "x" });
    expect(await retryItem(db, "u1", item.id, "ocr", deps)).toBe(true);
    expect(deps.ocr).toHaveBeenCalledWith(item.id, "u1");
    expect(await retryItem(db, "u1", item.id, "hash", deps)).toBe(true);
    expect(deps.hash).toHaveBeenCalledWith(item.id, "u1");
    const [link] = await db
      .insert(items)
      .values({
        userId: "u1",
        kind: "link",
        url: "https://example.com/",
        normalizedUrl: "https://example.com/",
        fetchStatus: "failed",
        fetchError: "boom",
      })
      .returning();
    expect(await retryItem(db, "u1", link.id, "link", deps)).toBe(true);
    const [row] = await db.select().from(items).where(eq(items.id, link.id));
    expect([row.fetchStatus, row.fetchError]).toEqual(["pending", null]);
    expect(deps.link).toHaveBeenCalledWith(link.id, "u1");
  });

  it("keeps the OCR failure when OCR is not configured and nothing was queued", async () => {
    const { db, image, deps } = await setup();
    deps.ocr.mockResolvedValue(false);
    const item = await image("u1", { ocrError: "ocr down" });
    expect(await retryItem(db, "u1", item.id, "ocr", deps)).toBe(false);
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect(row.ocrError).toBe("ocr down");
  });

  it("refuses another user's item and unknown ids without touching it", async () => {
    const { db, image, deps } = await setup();
    const theirs = await image("u2", { thumbnailError: "theirs" });
    expect(await retryItem(db, "u1", theirs.id, "thumbnail", deps)).toBe(false);
    expect(await retryItem(db, "u1", crypto.randomUUID(), "thumbnail", deps)).toBe(false);
    expect(await retryItem(db, "u1", "nope", "thumbnail", deps)).toBe(false);
    expect(deps.thumbnail).not.toHaveBeenCalled();
    const [row] = await db.select().from(items).where(eq(items.id, theirs.id));
    expect(row.thumbnailError).toBe("theirs");
  });

  it("refuses notes and non-link kinds for image retries", async () => {
    const { db, deps } = await setup();
    const [note] = await db
      .insert(items)
      .values({ userId: "u1", kind: "note", body: "x" })
      .returning();
    expect(await retryItem(db, "u1", note.id, "thumbnail", deps)).toBe(false);
    expect(await retryItem(db, "u1", note.id, "link", deps)).toBe(false);
  });
});

describe("retryAll", () => {
  it("retries every failure of the user and none of another user's", async () => {
    const { db, image, deps } = await setup();
    const mine = await image("u1", { thumbnailError: "a", ocrError: "b" });
    const theirs = await image("u2", { thumbnailError: "c" });
    expect(await retryAll(db, "u1", deps)).toBe(2);
    expect(deps.thumbnail).toHaveBeenCalledWith(mine.id, "u1");
    expect(deps.ocr).toHaveBeenCalledWith(mine.id, "u1");
    expect(deps.thumbnail).not.toHaveBeenCalledWith(theirs.id, expect.anything());
  });

  it("retries at most the given number of failures in one go", async () => {
    const { db, image, deps } = await setup();
    for (let i = 0; i < 5; i++) await image("u1", { thumbnailError: "x" });
    expect(await retryAll(db, "u1", deps, 3)).toBe(3);
    expect(deps.thumbnail).toHaveBeenCalledTimes(3);
  });
});

describe("without the worker schema", () => {
  it("reports zero counts and still lists failures from the app tables", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await db.insert(items).values({
      userId: "u1",
      kind: "image",
      storageKey: "k",
      mimeType: "image/png",
      thumbnailError: "corrupt",
    });

    const counts = await jobCounts(db, "u1");
    expect(counts).toHaveLength(4);
    expect(counts.every((row) => row.queued + row.running + row.failed + row.exhausted === 0)).toBe(
      true,
    );
    expect((await listFailures(db, "u1")).map((f) => f.kind)).toEqual(["thumbnail"]);
  });
});
