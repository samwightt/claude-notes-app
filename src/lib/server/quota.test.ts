import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { resetConfig } from "./config";
import { items } from "./db/schema";
import { createTestDb, createTestUser } from "./db/test-helpers";
import { assertWithinQuota, QuotaError } from "./quota";
import { stubConfigEnv } from "./test-env";

afterEach(() => {
  vi.unstubAllEnvs();
  resetConfig();
});

async function setup(env: Record<string, string>) {
  stubConfigEnv(env);
  const db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const add = (userId: string, sizeBytes = 0) =>
    db.insert(items).values({
      userId,
      kind: "image",
      mimeType: "image/png",
      storageKey: `k-${crypto.randomUUID()}`,
      sizeBytes,
    });
  return { db, add };
}

describe("assertWithinQuota", () => {
  beforeEach(() => resetConfig());

  it("allows a user below both limits", async () => {
    const { db, add } = await setup({ MAX_ITEMS_PER_USER: "2", MAX_STORAGE_BYTES_PER_USER: "100" });
    await add("alice", 40);
    await expect(assertWithinQuota(db, "alice", 50)).resolves.toBeUndefined();
  });

  it("refuses a new item once the item limit is reached", async () => {
    const { db, add } = await setup({ MAX_ITEMS_PER_USER: "2" });
    await add("alice");
    await add("alice");
    await expect(assertWithinQuota(db, "alice")).rejects.toBeInstanceOf(QuotaError);
  });

  it("refuses an upload that would pass the storage limit", async () => {
    const { db, add } = await setup({ MAX_STORAGE_BYTES_PER_USER: "100" });
    await add("alice", 80);
    await expect(assertWithinQuota(db, "alice", 30)).rejects.toThrow("storage limit");
    await expect(assertWithinQuota(db, "alice", 20)).resolves.toBeUndefined();
  });

  it("counts each user separately", async () => {
    const { db, add } = await setup({ MAX_ITEMS_PER_USER: "1", MAX_STORAGE_BYTES_PER_USER: "100" });
    await add("alice", 100);
    await expect(assertWithinQuota(db, "alice", 1)).rejects.toBeInstanceOf(QuotaError);
    await expect(assertWithinQuota(db, "bob", 100)).resolves.toBeUndefined();
  });

  it("keeps counting trashed items until they are purged", async () => {
    const { db, add } = await setup({ MAX_ITEMS_PER_USER: "1" });
    await add("alice");
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.userId, "alice"));
    await expect(assertWithinQuota(db, "alice")).rejects.toBeInstanceOf(QuotaError);
  });
});
