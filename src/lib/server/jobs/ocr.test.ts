import { eq } from "drizzle-orm";
import { describe, expect, it } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb } from "../db/test-helpers";
import { createMemoryOcr } from "../ocr/memory";
import { createMemoryStorage } from "../storage/memory";
import { displayKey } from "./keys";
import { recognizeItemText } from "./ocr";

const bytes = (...n: number[]) => new Uint8Array(n);

async function setup(values: Partial<typeof items.$inferInsert> = {}) {
  const db = await createTestDb();
  const storage = createMemoryStorage();
  const [item] = await db
    .insert(items)
    .values({ kind: "image", storageKey: "images/a.png", mimeType: "image/png", ...values })
    .returning();
  return { db, storage, item };
}

async function row(db: Awaited<ReturnType<typeof createTestDb>>, id: string) {
  const [r] = await db.select().from(items).where(eq(items.id, id));
  return r;
}

describe("recognizeItemText", () => {
  it("stores the recognized text on the item", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1, 2), "image/png");
    const ocr = createMemoryOcr(() => " hello\nworld \n");
    expect(await recognizeItemText(item.id, { db, storage, ocr })).toBe(true);
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBe("hello\nworld");
    expect(saved.ocrAt).toBeInstanceOf(Date);
    expect(ocr.calls[0]).toEqual(bytes(1, 2));
  });

  it("records an empty result for images without text", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1), "image/png");
    await recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr() });
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBe("");
    expect(saved.ocrAt).not.toBeNull();
  });

  it("reads the display copy for HEIC originals", async () => {
    const { db, storage, item } = await setup({
      storageKey: "images/a.heic",
      mimeType: "image/heic",
    });
    await storage.put("images/a.heic", bytes(9), "image/heic");
    await storage.put(displayKey("images/a.heic"), bytes(7), "image/webp");
    const ocr = createMemoryOcr(() => "x");
    await recognizeItemText(item.id, { db, storage, ocr });
    expect(ocr.calls[0]).toEqual(bytes(7));
  });

  it("throws when the HEIC display copy is not ready so the job retries", async () => {
    const { db, storage, item } = await setup({
      storageKey: "images/a.heic",
      mimeType: "image/heic",
    });
    await storage.put("images/a.heic", bytes(9), "image/heic");
    await expect(
      recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr() }),
    ).rejects.toThrow("not in storage");
  });

  it("leaves the item untouched and throws when the service is down", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1), "image/png");
    const ocr = {
      async recognize(): Promise<never> {
        throw new Error("connection refused");
      },
    };
    await expect(recognizeItemText(item.id, { db, storage, ocr })).rejects.toThrow(
      "connection refused",
    );
    const saved = await row(db, item.id);
    expect(saved.ocrText).toBeNull();
    expect(saved.ocrAt).toBeNull();
  });

  it("skips ids that are invalid, missing, or not images", async () => {
    const { db, storage, item } = await setup({ kind: "note", storageKey: null });
    const ocr = createMemoryOcr();
    expect(await recognizeItemText("nope", { db, storage, ocr })).toBe(false);
    expect(
      await recognizeItemText("00000000-0000-4000-8000-000000000000", { db, storage, ocr }),
    ).toBe(false);
    expect(await recognizeItemText(item.id, { db, storage, ocr })).toBe(false);
    expect(ocr.calls).toHaveLength(0);
  });

  it("throws when the original is missing from storage", async () => {
    const { db, storage, item } = await setup();
    await expect(
      recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr() }),
    ).rejects.toThrow("not in storage");
  });

  it("overwrites earlier text when run again", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1), "image/png");
    await recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr(() => "old") });
    await recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr(() => "new") });
    expect((await row(db, item.id)).ocrText).toBe("new");
  });

  it("strips NUL characters that Postgres cannot store", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1), "image/png");
    await recognizeItemText(item.id, { db, storage, ocr: createMemoryOcr(() => "a\0b") });
    expect((await row(db, item.id)).ocrText).toBe("ab");
  });

  it("throws on a malformed service response", async () => {
    const { db, storage, item } = await setup();
    await storage.put("images/a.png", bytes(1), "image/png");
    const ocr = { recognize: async () => ({}) as never };
    await expect(recognizeItemText(item.id, { db, storage, ocr })).rejects.toThrow("no text");
    expect((await row(db, item.id)).ocrAt).toBeNull();
  });
});
