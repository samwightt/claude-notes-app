import { UNREADABLE_IMAGE } from "./public-error";
import { eq } from "drizzle-orm";
import { items } from "../db/schema";
import { library } from "../library";
import { prepareImage } from "../images/decode";
import type { OcrClient } from "../ocr";
import { eventSources, ORIGINAL_MISSING, recordFailure } from "./failures";
import {
  loadOriginal,
  readAll,
  UnprocessableImageError,
  type ImageJobDeps,
} from "../images/loader";

export const OCR_INPUT_SIZE = 2000;

export interface OcrDeps extends ImageJobDeps {
  ocr: OcrClient;
}

export async function recognizeItemText(
  itemId: string,
  userId: string,
  { db, storage, ocr }: OcrDeps,
) {
  const owned = library(db, userId);
  const loaded = await loadOriginal(itemId, userId, { db, storage });
  if (!loaded) return false;
  const { item, original: stored } = loaded;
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
    console.error(`Could not prepare ${itemId} for OCR`, cause);
    await recordFailure(db, "ocr", item, UNREADABLE_IMAGE);
    throw new UnprocessableImageError(itemId, UNREADABLE_IMAGE);
  }

  const result = await ocr.recognize(new Uint8Array(normalized));
  const text = typeof result?.text === "string" ? result.text.replaceAll("\0", "").trim() : null;
  if (text === null) throw new Error("OCR service returned no text field");
  await db
    .update(items)
    .set({ ocrText: text, ocrAt: new Date(), ocrError: null, ocrErrorAt: null, ocrRepairs: 0 })
    .where(owned.items.owned(eq(items.id, itemId)));
  await owned.events.record(itemId, { kind: "ocr_done", source: eventSources.ocr });
  return true;
}
