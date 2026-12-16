import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vite-plus/test";
import { items, tags } from "./schema";
import { extractImageMetadata } from "../images/exif";
import { createTestDb } from "./test-helpers";

describe("schema", () => {
  it("stores notes", async () => {
    const db = await createTestDb();
    const [row] = await db.insert(items).values({ kind: "note", body: "hello" }).returning();
    expect(row.body).toBe("hello");
    expect(row.createdAt).toBeInstanceOf(Date);
  });

  it("stores image metadata and allows it to be empty", async () => {
    const db = await createTestDb();
    const read = (name: string) =>
      readFile(new URL(`../images/fixtures/${name}`, import.meta.url)).then(extractImageMetadata);
    const [photo] = await db
      .insert(items)
      .values({ kind: "image", ...(await read("with-exif.jpg")) })
      .returning();
    const [meme] = await db
      .insert(items)
      .values({ kind: "image", ...(await read("plain.jpg")) })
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

  it("rejects duplicate tag names", async () => {
    const db = await createTestDb();
    await db.insert(tags).values({ name: "memes" });
    await expect(db.insert(tags).values({ name: "memes" })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("duplicate key") },
    });
  });
});
