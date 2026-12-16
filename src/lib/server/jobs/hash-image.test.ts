import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { findDuplicates } from "../images/duplicates";
import { sha256Hex } from "../images/hash";
import { renderCircles, renderStripes, resizedJpegCopy } from "../images/test-images";
import { createMemoryStorage } from "../storage/test-helpers";
import { stubConfigEnv } from "../test-env";
import { enqueueMissingHashes, hashImage } from "./hash-image";

async function addImage(
  db: Awaited<ReturnType<typeof createTestDb>>,
  storage: ReturnType<typeof createMemoryStorage>,
  key: string,
  bytes: Uint8Array,
  extra: Partial<typeof items.$inferInsert> = {},
) {
  await storage.put(key, bytes, "image/png");
  const [row] = await db
    .insert(items)
    .values({ userId: "u1", kind: "image", storageKey: key, mimeType: "image/png", ...extra })
    .returning();
  return row;
}

beforeEach(() => stubConfigEnv());

describe("hashImage", () => {
  it("stores the SHA-256 and perceptual hash of the original", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const png = new Uint8Array(await renderCircles());
    const item = await addImage(db, storage, "a", png);
    expect(await hashImage(item.id, "u1", { db, storage })).toBe(true);
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect(row.contentSha256).toBe(sha256Hex(png));
    expect(row.perceptualHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it("flags a resized copy as a near duplicate and leaves an unrelated image alone", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const original = new Uint8Array(await renderCircles());
    const a = await addImage(db, storage, "a", original);
    const b = await addImage(db, storage, "b", new Uint8Array(await resizedJpegCopy(original)));
    const c = await addImage(db, storage, "c", new Uint8Array(await renderStripes()));
    for (const item of [a, b, c]) await hashImage(item.id, "u1", { db, storage });

    const result = await findDuplicates(db, a.id);
    expect(result.exact).toEqual([]);
    expect(result.near.map((m) => m.id)).toEqual([b.id]);
  });

  it("keeps an existing SHA-256 and ignores missing, non-image and malformed items", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const item = await addImage(db, storage, "a", new Uint8Array(await renderCircles()), {
      contentSha256: "kept",
    });
    await hashImage(item.id, "u1", { db, storage });
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect(row.contentSha256).toBe("kept");

    const [note] = await db.insert(items).values({ userId: "u1", kind: "note" }).returning();
    expect(await hashImage(note.id, "u1", { db, storage })).toBe(false);
    expect(await hashImage("6f1c1c1e-3f3a-4a3b-9a55-0a8d8f7a1b11", "u1", { db, storage })).toBe(
      false,
    );
    expect(await hashImage("not-a-uuid", "u1", { db, storage })).toBe(false);
  });

  it("throws when the original is missing so the job retries", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const [item] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", storageKey: "gone", mimeType: "image/png" })
      .returning();
    await expect(hashImage(item.id, "u1", { db, storage })).rejects.toThrow("not in storage");
  });
});

describe("hashImage with an undecodable original", () => {
  it("still records the SHA-256 and throws, so the backfill does not requeue it", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const storage = createMemoryStorage();
    const item = await addImage(db, storage, "bad", new Uint8Array([1, 2, 3]));
    await expect(hashImage(item.id, "u1", { db, storage })).rejects.toThrow(/./);
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect(row.contentSha256).toBe(sha256Hex(new Uint8Array([1, 2, 3])));
    expect(row.perceptualHash).toBeNull();
    expect(
      await enqueueMissingHashes(db, vi.fn<(id: string, userId: string) => Promise<void>>()),
    ).toBe(0);
  });
});

describe("enqueueMissingHashes", () => {
  it("queues only images that still lack a SHA-256", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const [missing] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", ...imageFile() })
      .returning();
    const [noSha] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", ...imageFile(), perceptualHash: "0".repeat(16) })
      .returning();
    await db.insert(items).values({
      userId: "u1",
      kind: "image",
      ...imageFile(),
      perceptualHash: "0".repeat(16),
      contentSha256: "x",
    });
    await db.insert(items).values({ userId: "u1", kind: "note" });
    const enqueue = vi.fn<(id: string, userId: string) => Promise<void>>().mockResolvedValue();
    expect(await enqueueMissingHashes(db, enqueue)).toBe(2);
    expect(enqueue.mock.calls.map((c) => c[0]).sort()).toEqual([missing.id, noSha.id].sort());
    expect(enqueue.mock.calls.every((c) => c[1] === "u1")).toBe(true);
  });
});

describe("hashImage isolation", () => {
  it("does not hash another user's item", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await createTestUser(db, "u2");
    const storage = createMemoryStorage();
    const item = await addImage(db, storage, "a", new Uint8Array(await renderCircles()));
    expect(await hashImage(item.id, "u2", { db, storage })).toBe(false);
    const [row] = await db.select().from(items).where(eq(items.id, item.id));
    expect(row.contentSha256).toBeNull();
  });
});
