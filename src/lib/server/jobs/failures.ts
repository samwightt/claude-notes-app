import { and, eq, sql } from "drizzle-orm";
import type { Database } from "../db/types";
import { items } from "../db/schema";

export type FailureKind = "thumbnail" | "ocr";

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

function ownerOf({ id, userId }: ItemRef) {
  return and(eq(items.id, id), eq(items.userId, userId));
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
  await db.update(items).set(values).where(ownerOf(item));
}

export async function clearFailure(db: Database, kind: FailureKind, item: ItemRef) {
  const values =
    kind === "thumbnail"
      ? { thumbnailError: null, thumbnailErrorAt: null, thumbnailRepairs: 0 }
      : { ocrError: null, ocrErrorAt: null, ocrRepairs: 0 };
  await db.update(items).set(values).where(ownerOf(item));
}

export async function countRepair(db: Database, kind: FailureKind, item: ItemRef) {
  const { repairs } = failureColumns[kind];
  const values =
    kind === "thumbnail"
      ? { thumbnailRepairs: sql`${repairs} + 1` }
      : { ocrRepairs: sql`${repairs} + 1` };
  await db.update(items).set(values).where(ownerOf(item));
}
