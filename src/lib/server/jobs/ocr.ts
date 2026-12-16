import { eq } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { library } from "../library";
import { prepareImage } from "../images/decode";
import type { OcrClient } from "../ocr";
import type { ObjectStorage } from "../storage";
import { ORIGINAL_MISSING, recordFailure } from "./failures";
import { readAll, UnprocessableImageError } from "./thumbnail";

export const OCR_INPUT_SIZE = 2000;

export interface OcrDeps {
  db: Database;
  storage: ObjectStorage;
  ocr: OcrClient;
}

export async function recognizeItemText(
  itemId: string,
  userId: string,
  { db, storage, ocr }: OcrDeps,
) {
  const owned = library(db, userId);
  const item = await owned.items.find(itemId);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const stored = await storage.get(item.storageKey);
  if (!stored) {
    await recordFailure(db, "ocr", item, ORIGINAL_MISSING);
    throw new UnprocessableImageError(item.id, ORIGINAL_MISSING);
  }

  let normalized: Buffer;
  try {
    const open = await prepareImage(await readAll(stored.body), item.mimeType);
    normalized = await open()
      .resize(OCR_INPUT_SIZE, OCR_INPUT_SIZE, { fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer();
  } catch (cause) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    await recordFailure(db, "ocr", item, reason);
    throw new UnprocessableImageError(itemId, reason);
  }

  const result = await ocr.recognize(new Uint8Array(normalized));
  const text = typeof result?.text === "string" ? result.text.replaceAll("\0", "").trim() : null;
  if (text === null) throw new Error("OCR service returned no text field");
  await db
    .update(items)
    .set({ ocrText: text, ocrAt: new Date(), ocrError: null, ocrErrorAt: null, ocrRepairs: 0 })
    .where(owned.items.owned(eq(items.id, itemId)));
  return true;
}
