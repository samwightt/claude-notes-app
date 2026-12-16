import { eq } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { needsDisplayCopy } from "../images/decode";
import type { OcrClient } from "../ocr";
import type { ObjectStorage } from "../storage";
import { displayKey } from "./keys";

export interface OcrDeps {
  db: Database;
  storage: ObjectStorage;
  ocr: OcrClient;
}

async function readAll(body: ReadableStream<Uint8Array>) {
  return new Uint8Array(await new Response(body).arrayBuffer());
}

export async function recognizeItemText(itemId: string, { db, storage, ocr }: OcrDeps) {
  if (!v.is(v.pipe(v.string(), v.uuid()), itemId)) return false;
  const [item] = await db.select().from(items).where(eq(items.id, itemId)).limit(1);
  if (!item || item.kind !== "image" || !item.storageKey) return false;

  const key = needsDisplayCopy(item.mimeType) ? displayKey(item.storageKey) : item.storageKey;
  const stored = await storage.get(key);
  if (!stored) throw new Error(`${key} is not in storage yet`);

  const result = await ocr.recognize(await readAll(stored.body));
  const text = typeof result?.text === "string" ? result.text.replaceAll("\0", "").trim() : null;
  if (text === null) throw new Error("OCR service returned no text field");
  await db
    .update(items)
    .set({ ocrText: text, ocrAt: new Date() })
    .where(eq(items.id, itemId));
  return true;
}
