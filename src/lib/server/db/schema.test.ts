import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { items, tags, user } from "./schema";
import { extractImageMetadata } from "../images/exif";
import { createTestDb, createTestUser, imageFile } from "./test-helpers";

describe("schema", () => {
  it("stores notes", async () => {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const [row] = await db
      .insert(items)
      .values({ userId, kind: "note", body: "hello" })
      .returning();
    expect(row.body).toBe("hello");
    expect(row.createdAt).toBeInstanceOf(Date);
  });

  it("stores image metadata and allows it to be empty", async () => {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const read = (name: string) =>
      readFile(new URL(`../images/fixtures/${name}`, import.meta.url)).then(extractImageMetadata);
    const [photo] = await db
      .insert(items)
      .values({ userId, kind: "image", ...imageFile(), ...(await read("with-exif.jpg")) })
      .returning();
    const [meme] = await db
      .insert(items)
      .values({ userId, kind: "image", ...imageFile(), ...(await read("plain.jpg")) })
      .returning();
    expect(photo.capturedAt).toEqual(new Date("2023-07-14T18:30:05Z"));
    expect(photo.latitude).toBeCloseTo(48.8584, 4);
    expect(photo.cameraModel).toBe("iPhone 15 Pro");
    expect([
      meme.capturedAt,
      meme.latitude,
      meme.longitude,
      meme.cameraMake,
      meme.cameraModel,
    ]).toEqual([null, null, null, null, null]);
  });

  it("rejects duplicate tag names for one user but allows them across users", async () => {
    const db = await createTestDb();
    const a = await createTestUser(db, "a");
    const b = await createTestUser(db, "b");
    await db.insert(tags).values({ userId: a, name: "memes" });
    await expect(db.insert(tags).values({ userId: a, name: "memes" })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("duplicate key") },
    });
    await expect(db.insert(tags).values({ userId: b, name: "memes" })).resolves.toBeDefined();
  });

  it("requires an owner for items and tags", async () => {
    const db = await createTestDb();
    await expect(db.insert(items).values({ userId: "nobody", kind: "note" })).rejects.toBeDefined();
    await expect(db.insert(tags).values({ userId: "nobody", name: "x" })).rejects.toBeDefined();
  });

  it("deletes a user's library with the user", async () => {
    const db = await createTestDb();
    const a = await createTestUser(db, "a");
    await db.insert(items).values({ userId: a, kind: "note" });
    await db.insert(tags).values({ userId: a, name: "x" });
    await db.delete(user).where(eq(user.id, a));
    expect(await db.select().from(items)).toHaveLength(0);
    expect(await db.select().from(tags)).toHaveLength(0);
  });

  describe("item kind", () => {
    it("rejects an unknown kind", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      await expect(
        db.insert(items).values({ userId, kind: "video" as unknown as "note" }),
      ).rejects.toMatchObject({ cause: { message: expect.stringContaining("item_kind") } });
    });

    it("requires images to have a storage key and a mime type", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      const rejected = { cause: { message: expect.stringContaining("items_image_has_file") } };
      await expect(db.insert(items).values({ userId, kind: "image" })).rejects.toMatchObject(
        rejected,
      );
      await expect(
        db.insert(items).values({ userId, kind: "image", mimeType: "image/png" }),
      ).rejects.toMatchObject(rejected);
      await expect(
        db.insert(items).values({ userId, kind: "image", storageKey: "images/a" }),
      ).rejects.toMatchObject(rejected);
      await expect(
        db.insert(items).values({ userId, kind: "image", ...imageFile() }),
      ).resolves.toBeDefined();
    });

    it("does not require file columns for notes and sets", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      await expect(
        db.insert(items).values([
          { userId, kind: "note" },
          { userId, kind: "set" },
        ]),
      ).resolves.toBeDefined();
    });

    it("stops an update from stripping an image's file", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      const [image] = await db
        .insert(items)
        .values({ userId, kind: "image", ...imageFile() })
        .returning();
      await expect(
        db.update(items).set({ storageKey: null }).where(eq(items.id, image.id)),
      ).rejects.toMatchObject({
        cause: { message: expect.stringContaining("items_image_has_file") },
      });
    });
  });

  describe("link items", () => {
    const link = (userId: string, extra: Record<string, unknown> = {}) => ({
      userId,
      kind: "link" as const,
      url: "https://example.com/a?utm_source=x#top",
      normalizedUrl: "https://example.com/a",
      fetchStatus: "pending" as const,
      ...extra,
    });
    const rejected = (name: string) => ({
      cause: { message: expect.stringContaining(name) },
    });

    it("stores a link with its fetch state and metadata", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      const fetchedAt = new Date();
      const [row] = await db
        .insert(items)
        .values(
          link(userId, {
            title: "Example",
            body: "A page",
            siteName: "Example",
            faviconKey: "links/x/favicon.webp",
            imageKey: "links/x/image.webp",
            fetchStatus: "ready",
            fetchedAt,
          }),
        )
        .returning();
      expect(row).toMatchObject({ kind: "link", fetchStatus: "ready", siteName: "Example" });
      expect(row.fetchedAt).toEqual(fetchedAt);
    });

    it("records a failed fetch with its error", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      const [row] = await db
        .insert(items)
        .values(link(userId, { fetchStatus: "failed", fetchError: "timed out" }))
        .returning();
      expect(row.fetchError).toBe("timed out");
    });

    it("rejects links without a url or a fetch status", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      const name = "items_link_has_url";
      await expect(db.insert(items).values(link(userId, { url: null }))).rejects.toMatchObject(
        rejected(name),
      );
      await expect(
        db.insert(items).values(link(userId, { normalizedUrl: null })),
      ).rejects.toMatchObject(rejected(name));
      await expect(
        db.insert(items).values(link(userId, { fetchStatus: null })),
      ).rejects.toMatchObject(rejected(name));
    });

    it("rejects urls that are not http or https", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      for (const bad of [
        "javascript:alert(1)",
        "ftp://example.com/a",
        "file:///etc/passwd",
        "https://",
        "https://a b",
      ]) {
        await expect(
          db.insert(items).values(link(userId, { url: bad, normalizedUrl: bad })),
        ).rejects.toMatchObject(rejected("items_link_has_url"));
      }
    });

    it("rejects link columns on other kinds", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      await expect(
        db.insert(items).values({ userId, kind: "note", url: "https://example.com" }),
      ).rejects.toMatchObject(rejected("items_link_columns_only_on_links"));
      await expect(
        db.insert(items).values({ userId, kind: "note", fetchStatus: "pending" }),
      ).rejects.toMatchObject(rejected("items_link_columns_only_on_links"));
    });

    it("allows the same url to be saved more than once", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      await expect(
        db
          .insert(items)
          .values([link(userId), link(userId)])
          .returning(),
      ).resolves.toHaveLength(2);
    });

    it("deletes links with their owner", async () => {
      const db = await createTestDb();
      const userId = await createTestUser(db, "u1");
      await db.insert(items).values(link(userId));
      await db.delete(user).where(eq(user.id, userId));
      expect(await db.select().from(items)).toHaveLength(0);
    });
  });
});
