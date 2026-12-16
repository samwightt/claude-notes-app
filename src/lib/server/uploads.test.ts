import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";
import { items } from "./db/schema";
import { createTestDb } from "./db/test-helpers";
import { createMemoryStorage } from "./storage/memory";
import { saveImageUpload, sniffImageType, UploadError } from "./uploads";

const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0];

const file = (bytes: number[] | string, name: string, type = "") =>
  new File([typeof bytes === "string" ? bytes : new Uint8Array(bytes)], name, { type });

async function setup() {
  const db = await createTestDb();
  const storage = createMemoryStorage();
  return { db, storage };
}

describe("saveImageUpload", () => {
  it("stores a PNG and creates one item with its metadata", async () => {
    const { db, storage } = await setup();
    const id = await saveImageUpload({
      db: db as never,
      storage,
      file: file(PNG, "meme.png", "image/png"),
      lastModified: Date.UTC(2024, 0, 2),
    });
    const rows = await db.select().from(items);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      id,
      kind: "image",
      originalName: "meme.png",
      mimeType: "image/png",
      sizeBytes: PNG.length,
    });
    expect(rows[0].fileLastModified?.toISOString()).toBe("2024-01-02T00:00:00.000Z");
    expect(storage.keys()).toEqual([rows[0].storageKey]);
  });

  it("detects JPEG from content, not the client-supplied type", async () => {
    const { db, storage } = await setup();
    await saveImageUpload({ db: db as never, storage, file: file(JPEG, "a.bin", "text/plain") });
    const [row] = await db.select().from(items);
    expect(row.mimeType).toBe("image/jpeg");
    expect(row.fileLastModified).toBeNull();
  });

  it("rejects non-images and creates nothing", async () => {
    const { db, storage } = await setup();
    await expect(
      saveImageUpload({ db: db as never, storage, file: file("<html></html>", "x.png", "image/png") }),
    ).rejects.toMatchObject({ status: 415 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toHaveLength(0);
  });

  it("rejects oversized files and creates nothing", async () => {
    const { db, storage } = await setup();
    const promise = saveImageUpload({
      db: db as never,
      storage,
      file: file(PNG, "big.png"),
      maxBytes: 4,
    });
    await expect(promise).rejects.toBeInstanceOf(UploadError);
    await expect(promise).rejects.toMatchObject({ status: 413 });
    expect(await db.select().from(items)).toHaveLength(0);
    expect(storage.keys()).toHaveLength(0);
  });

  it("rejects empty files", async () => {
    const { db, storage } = await setup();
    await expect(
      saveImageUpload({ db: db as never, storage, file: file([], "e.png") }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("removes the stored object if the insert fails", async () => {
    const { storage } = await setup();
    const db = {
      insert: () => ({
        values: () => ({
          returning: () => Promise.reject(new Error("db down")),
        }),
      }),
    };
    await expect(
      saveImageUpload({ db: db as never, storage, file: file(PNG, "a.png") }),
    ).rejects.toThrow("db down");
    expect(storage.keys()).toHaveLength(0);
  });
});

describe("saveImageUpload metadata", () => {
  it("stores extracted EXIF metadata on the item", async () => {
    const { db, storage } = await setup();
    const bytes = readFileSync(new URL("./images/fixtures/with-exif.jpg", import.meta.url));
    await saveImageUpload({
      db: db as never,
      storage,
      file: new File([bytes], "photo.jpg", { type: "image/jpeg" }),
    });
    const [row] = await db.select().from(items);
    expect(row.capturedAt).toBeInstanceOf(Date);
    expect(row.cameraMake).toBeTruthy();
    expect(row.latitude).not.toBeNull();
  });
});

describe("saveImageUpload input hygiene", () => {
  it("ignores an out-of-range lastModified and cleans the file name", async () => {
    const { db, storage } = await setup();
    await saveImageUpload({
      db: db as never,
      storage,
      file: file(PNG, "bad\0name.png"),
      lastModified: 1e17,
    });
    const [row] = await db.select().from(items);
    expect(row.fileLastModified).toBeNull();
    expect(row.originalName).toBe("badname.png");
  });
});

describe("sniffImageType", () => {
  it("recognises WebP and AVIF", () => {
    const webp = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
    const avif = [0, 0, 0, 0x1c, 0x66, 0x74, 0x79, 0x70, 0x61, 0x76, 0x69, 0x66];
    expect(sniffImageType(new Uint8Array(webp))).toBe("image/webp");
    expect(sniffImageType(new Uint8Array(avif))).toBe("image/avif");
    expect(sniffImageType(new Uint8Array([1, 2, 3]))).toBeNull();
  });
});
