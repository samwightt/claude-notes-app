import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { resetConfig } from "./config";
import { items } from "./db/schema";
import { createTestDb, createTestUser } from "./db/test-helpers";
import { library } from "./library";
import { assertCanUseTag, assertWithinQuota, onQuotaError, QuotaError } from "./quota";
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

describe("assertCanUseTag", () => {
  beforeEach(() => resetConfig());

  it("allows a new tag below the limit and refuses one at it", async () => {
    const { db } = await setup({ MAX_TAGS_PER_USER: "1" });
    await expect(assertCanUseTag(db, "alice", "art")).resolves.toBeUndefined();
    await library(db, "alice").tags.insert({ name: "art" });
    await expect(assertCanUseTag(db, "alice", "music")).rejects.toBeInstanceOf(QuotaError);
  });

  it("still allows reusing an existing tag at the limit, ignoring case", async () => {
    const { db } = await setup({ MAX_TAGS_PER_USER: "1" });
    await library(db, "alice").tags.insert({ name: "Art" });
    await expect(assertCanUseTag(db, "alice", " art ")).resolves.toBeUndefined();
  });

  it("counts each user's tags separately", async () => {
    const { db } = await setup({ MAX_TAGS_PER_USER: "1" });
    await library(db, "alice").tags.insert({ name: "art" });
    await expect(assertCanUseTag(db, "bob", "music")).resolves.toBeUndefined();
  });
});

describe("onQuotaError", () => {
  it("returns the result when nothing is refused", async () => {
    await expect(
      onQuotaError(
        async () => 7,
        () => "refused",
      ),
    ).resolves.toBe(7);
  });

  it("hands a quota refusal to the handler", async () => {
    const result = await onQuotaError(
      async () => {
        throw new QuotaError("full");
      },
      (error) => `${error.status}: ${error.message}`,
    );
    expect(result).toBe("413: full");
  });

  it("rethrows any other error", async () => {
    await expect(
      onQuotaError(
        async () => {
          throw new Error("boom");
        },
        () => "refused",
      ),
    ).rejects.toThrow("boom");
  });
});
