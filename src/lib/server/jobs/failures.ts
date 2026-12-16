import { eq, sql } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";
import { library } from "../library";
import { OCR_TASK, THUMBNAIL_TASK } from "./queue";

export type FailureKind = "thumbnail" | "ocr";

export const eventSources = { thumbnail: THUMBNAIL_TASK, ocr: OCR_TASK } as const;

export const ORIGINAL_MISSING = "original missing";
export const MAX_REPAIRS = 3;
export const RETRY_FAILED_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

export const failureColumns = {
  thumbnail: {
    error: items.thumbnailError,
    errorAt: items.thumbnailErrorAt,
    repairs: items.thumbnailRepairs,
  },
  ocr: { error: items.ocrError, errorAt: items.ocrErrorAt, repairs: items.ocrRepairs },
} as const;

interface ItemRef {
  id: string;
  userId: string;
}

function ownerOf(db: Database, { id, userId }: ItemRef) {
  return library(db, userId).items.owned(eq(items.id, id));
}

export async function recordFailure(
  db: Database,
  kind: FailureKind,
  item: ItemRef,
  reason: string,
  now = new Date(),
) {
  const values =
    kind === "thumbnail"
      ? { thumbnailError: reason, thumbnailErrorAt: now }
      : { ocrError: reason, ocrErrorAt: now };
  await db.update(items).set(values).where(ownerOf(db, item));
  await library(db, item.userId).events.record(
    item.id,
    { kind: `${kind}_failed`, source: eventSources[kind], message: reason },
    now,
  );
}

export function clearedFailure(kind: FailureKind) {
  return kind === "thumbnail"
    ? { thumbnailError: null, thumbnailErrorAt: null, thumbnailRepairs: 0 }
    : { ocrError: null, ocrErrorAt: null, ocrRepairs: 0 };
}

export async function clearFailure(db: Database, kind: FailureKind, item: ItemRef) {
  await db.update(items).set(clearedFailure(kind)).where(ownerOf(db, item));
}

export async function countRepair(db: Database, kind: FailureKind, item: ItemRef, by = 1) {
  const { repairs } = failureColumns[kind];
  const count = sql`${repairs} + ${by}`;
  const values = kind === "thumbnail" ? { thumbnailRepairs: count } : { ocrRepairs: count };
  await db.update(items).set(values).where(ownerOf(db, item));
}
