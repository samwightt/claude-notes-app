import { readFile } from "node:fs/promises";
import { eq } from "drizzle-orm";
import sharp from "sharp";
import { describe, expect, it } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { createMemoryOcr } from "../ocr/memory";
import { createMemoryStorage } from "../storage/test-helpers";
import { library } from "../library";
import { OCR_INPUT_SIZE, recognizeItemText } from "./ocr";
import { UnprocessableImageError } from "../images/loader";

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47];

async function image(width: number, height: number, format: "png" | "webp" | "avif" = "png") {
  const base = sharp({
    create: { width, height, channels: 3, background: { r: 10, g: 20, b: 30 } },
  });
  return new Uint8Array(await base[format]().toBuffer());
}

async function setup(values: Partial<typeof items.$inferInsert> = {}, original?: Uint8Array) {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  const storage = createMemoryStorage();
  const [item] = await db
    .insert(items)
    .values({
      userId: "u1",
      kind: "image",
      storageKey: "images/a.png",
      mimeType: "image/png",
      ...values,
    })
    .returning();
  if (item.storageKey) {
    await storage.put(item.storageKey, original ?? (await image(40, 20)), "image/png");
  }
  return { db, storage, item };
}

async function row(db: Awaited<ReturnType<typeof createTestDb>>, id: string) {
  const [r] = await db.select().from(items).where(eq(items.id, id));
  return r;
}

describe("recognizeItemText", () => {
  it("marks an undecodable image as permanently failed without calling the engine", async () => {
    const { db, storage, item } = await setup({}, new Uint8Array([1, 2, 3]));
    const ocr = createMemoryOcr();
    await expect(recognizeItemText(item.id, "u1", { db, storage, ocr })).rejects.toBeInstanceOf(
      UnprocessableImageError,
    );
    expect(ocr.calls).toHaveLength(0);
    const saved = await row(db, item.id);
    expect(saved.ocrError).toBeTruthy();
    expect(saved.ocrAt).toBeNull();
  });

  it("clears an earlier error once text is recognized", async () => {
    const { db, storage, item } = await setup({ ocrError: "old" });
    await recognizeItemText(item.id, "u1", { db, storage, ocr: createMemoryOcr(() => "hi") });
    expect((await row(db, item.id)).ocrError).toBeNull();
  });

  it("records the outcome in the item history", async () => {
    const good = await setup();
    await recognizeItemText(good.item.id, "u1", {
      db: good.db,
      storage: good.storage,
      ocr: createMemoryOcr(() => "hi"),
    });
    expect(
      (await library(good.db, "u1").events.list(good.item.id)).map((e) => [e.kind, e.source]),
    ).toEqual([["ocr_done", "recognize-text"]]);

    const bad = await setup({}, new Uint8Array([1, 2, 3]));
    await expect(
      recognizeItemText(bad.item.id, "u1", {
        db: bad.db,
        storage: bad.storage,
        ocr: createMemoryOcr(),
      }),
    ).rejects.toBeInstanceOf(UnprocessableImageError);
    const [failed] = await library(bad.db, "u1").events.list(bad.item.id);
    expect(failed).toMatchObject({ kind: "ocr_failed", source: "recognize-text" });
    expect(failed.message).toBeTruthy();
  });

  it("stores the recognized text on the item", async () => {
    const { db, storage, item } = await setup();
    const ocr = createMemoryOcr(() => " hello\nworld \n");
    expect(await recognizeItemText(item.id, "u1", { db, storage, ocr })).toBe(true);
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBe("hello\nworld");
    expect(saved.ocrAt).toBeInstanceOf(Date);
  });

  it("sends the engine a normalized PNG", async () => {
    const { db, storage, item } = await setup({}, await image(40, 20, "webp"));
    const ocr = createMemoryOcr();
    await recognizeItemText(item.id, "u1", { db, storage, ocr });
    expect(Array.from(ocr.calls[0].slice(0, 4))).toEqual(PNG_SIGNATURE);
  });

  it("downscales large images before sending them", async () => {
    const { db, storage, item } = await setup({}, await image(4000, 1000));
    const ocr = createMemoryOcr();
    await recognizeItemText(item.id, "u1", { db, storage, ocr });
    const meta = await sharp(ocr.calls[0]).metadata();
    expect(meta.width).toBe(OCR_INPUT_SIZE);
    expect(meta.height).toBe(OCR_INPUT_SIZE / 4);
  });

  it("does not enlarge small images", async () => {
    const { db, storage, item } = await setup();
    const ocr = createMemoryOcr();
    await recognizeItemText(item.id, "u1", { db, storage, ocr });
    expect((await sharp(ocr.calls[0]).metadata()).width).toBe(40);
  });

  it("converts AVIF originals", async () => {
    const { db, storage, item } = await setup(
      { storageKey: "images/a.avif", mimeType: "image/avif" },
      await image(40, 20, "avif"),
    );
    const ocr = createMemoryOcr();
    await recognizeItemText(item.id, "u1", { db, storage, ocr });
    expect(Array.from(ocr.calls[0].slice(0, 4))).toEqual(PNG_SIGNATURE);
  });

  it("converts HEIC originals without needing the display copy", async () => {
    const heic = new Uint8Array(
      await readFile(new URL("../images/fixtures/sample.heic", import.meta.url)),
    );
    const { db, storage, item } = await setup(
      { storageKey: "images/a.heic", mimeType: "image/heic" },
      heic,
    );
    const ocr = createMemoryOcr(() => "x");
    await recognizeItemText(item.id, "u1", { db, storage, ocr });
    expect(Array.from(ocr.calls[0].slice(0, 4))).toEqual(PNG_SIGNATURE);
  });

  it("records an empty result for images without text", async () => {
    const { db, storage, item } = await setup();
    await recognizeItemText(item.id, "u1", { db, storage, ocr: createMemoryOcr() });
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBe("");
    expect(saved.ocrAt).not.toBeNull();
  });

  it("leaves the item untouched and throws when the service is down", async () => {
    const { db, storage, item } = await setup();
    const ocr = {
      async recognize(): Promise<never> {
        throw new Error("connection refused");
      },
    };
    await expect(recognizeItemText(item.id, "u1", { db, storage, ocr })).rejects.toThrow(
      "connection refused",
    );
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBeNull();
    expect(saved.ocrAt).toBeNull();
  });

  it("marks the item permanently failed when the original is missing", async () => {
    const { db, item } = await setup();
    await expect(
      recognizeItemText(item.id, "u1", {
        db,
        storage: createMemoryStorage(),
        ocr: createMemoryOcr(),
      }),
    ).rejects.toBeInstanceOf(UnprocessableImageError);
    expect((await row(db, item.id)).ocrError).toBe("original missing");
  });

  it("overwrites earlier text when run again", async () => {
    const { db, storage, item } = await setup();
    await recognizeItemText(item.id, "u1", { db, storage, ocr: createMemoryOcr(() => "old") });
    await recognizeItemText(item.id, "u1", { db, storage, ocr: createMemoryOcr(() => "new") });
    expect((await row(db, item.id)).ocrText).toBe("new");
  });

  it("strips NUL characters that Postgres cannot store", async () => {
    const { db, storage, item } = await setup();
    await recognizeItemText(item.id, "u1", { db, storage, ocr: createMemoryOcr(() => "a\0b") });
    expect((await row(db, item.id)).ocrText).toBe("ab");
  });

  it("throws on a malformed service response", async () => {
    const { db, storage, item } = await setup();
    const ocr = { recognize: async () => ({}) as never };
    await expect(recognizeItemText(item.id, "u1", { db, storage, ocr })).rejects.toThrow("no text");
    expect((await row(db, item.id)).ocrAt).toBeNull();
  });

  it("skips ids that are invalid, missing, or not images", async () => {
    const { db, storage, item } = await setup({ kind: "note", storageKey: null });
    const ocr = createMemoryOcr();
    expect(await recognizeItemText("nope", "u1", { db, storage, ocr })).toBe(false);
    expect(
      await recognizeItemText("00000000-0000-4000-8000-000000000000", "u1", { db, storage, ocr }),
    ).toBe(false);
    expect(await recognizeItemText(item.id, "u1", { db, storage, ocr })).toBe(false);
    expect(ocr.calls).toHaveLength(0);
  });

  it("does not read or write another user's item", async () => {
    const { db, storage, item } = await setup();
    await createTestUser(db, "u2");
    const ocr = createMemoryOcr(() => "secret");
    expect(await recognizeItemText(item.id, "u2", { db, storage, ocr })).toBe(false);
    expect(ocr.calls).toHaveLength(0);
    expect((await row(db, item.id)).ocrText).toBeNull();
  });
});
