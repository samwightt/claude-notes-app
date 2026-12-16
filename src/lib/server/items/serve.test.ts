import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { library } from "../library";
import { createMemoryStorage } from "../storage/test-helpers";
import { linkFaviconKey, linkImageKey } from "../storage/keys";
import { serveItemImage, serveLinkImage } from "./serve";

async function setup() {
  const db = await createTestDb();
  const owner = await createTestUser(db, "owner");
  const other = await createTestUser(db, "other");
  const storage = createMemoryStorage();
  const saved = await library(db, owner).items.insert({
    kind: "link",
    url: "https://example.com/",
    normalizedUrl: "https://example.com/",
    fetchStatus: "ready",
  });
  return { db, storage, owner, other, saved };
}

async function withFiles(ctx: Awaited<ReturnType<typeof setup>>) {
  const { db, storage, owner, saved } = ctx;
  await storage.put(linkImageKey(saved.id), new Uint8Array([1, 2]), "image/webp");
  await storage.put(linkFaviconKey(saved.id), new Uint8Array([3]), "image/webp");
  const { items } = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  await db
    .update(items)
    .set({ imageKey: linkImageKey(saved.id), faviconKey: linkFaviconKey(saved.id) })
    .where(eq(items.id, saved.id));
  return { db, storage, owner, other: ctx.other, saved };
}

describe("serveLinkImage", () => {
  it("serves the stored preview and favicon to the owner", async () => {
    const { db, storage, owner, saved } = await withFiles(await setup());
    const preview = await serveLinkImage({ db, storage }, owner, saved.id, "preview");
    expect(preview?.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await preview!.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
    const favicon = await serveLinkImage({ db, storage }, owner, saved.id, "favicon");
    expect(new Uint8Array(await favicon!.arrayBuffer())).toEqual(new Uint8Array([3]));
  });

  it("returns null until the fetch job has stored a file", async () => {
    const { db, storage, owner, saved } = await setup();
    expect(await serveLinkImage({ db, storage }, owner, saved.id, "preview")).toBeNull();
    expect(await serveLinkImage({ db, storage }, owner, saved.id, "favicon")).toBeNull();
  });

  it("does not serve another user's link files", async () => {
    const { db, storage, other, saved } = await withFiles(await setup());
    expect(await serveLinkImage({ db, storage }, other, saved.id, "preview")).toBeNull();
  });

  it("does not serve files for items that are not links", async () => {
    const { db, storage, owner } = await setup();
    const note = await library(db, owner).items.insert({ kind: "note", body: "x" });
    expect(await serveLinkImage({ db, storage }, owner, note.id, "preview")).toBeNull();
  });

  it("does not serve trashed links", async () => {
    const ctx = await withFiles(await setup());
    await library(ctx.db, ctx.owner).items.trash(ctx.saved.id);
    expect(
      await serveLinkImage(
        { db: ctx.db, storage: ctx.storage },
        ctx.owner,
        ctx.saved.id,
        "preview",
      ),
    ).toBeNull();
  });
});

describe("image responses", () => {
  it("send the same safety headers for links and images, with different cache lifetimes", async () => {
    const ctx = await withFiles(await setup());
    const link = await serveLinkImage(ctx, ctx.owner, ctx.saved.id, "preview");
    const image = await library(ctx.db, ctx.owner).items.insert({
      kind: "image",
      storageKey: "originals/a",
      mimeType: "image/png",
    });
    await ctx.storage.put("originals/a", new Uint8Array([9]), "image/png");
    const served = await serveItemImage(ctx, ctx.owner, image.id, "original");
    for (const response of [link, served]) {
      expect(response?.headers.get("x-content-type-options")).toBe("nosniff");
      expect(response?.headers.get("content-security-policy")).toBe("sandbox");
    }
    expect(link?.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(served?.headers.get("cache-control")).toBe("private, max-age=31536000, immutable");
  });

  it("still serves a trashed image, so the trash page can show it", async () => {
    const ctx = await setup();
    const owned = library(ctx.db, ctx.owner);
    const image = await owned.items.insert({
      kind: "image",
      storageKey: "originals/b",
      mimeType: "image/png",
    });
    await ctx.storage.put("originals/b", new Uint8Array([9]), "image/png");
    await owned.items.trash(image.id);
    expect(await serveItemImage(ctx, ctx.owner, image.id, "original")).not.toBeNull();
  });

  it("does not serve another user's image", async () => {
    const ctx = await setup();
    const image = await library(ctx.db, ctx.owner).items.insert({
      kind: "image",
      storageKey: "originals/c",
      mimeType: "image/png",
    });
    await ctx.storage.put("originals/c", new Uint8Array([9]), "image/png");
    expect(await serveItemImage(ctx, ctx.other, image.id, "original")).toBeNull();
  });
});
