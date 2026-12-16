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
});
