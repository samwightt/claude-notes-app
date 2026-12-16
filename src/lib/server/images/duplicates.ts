import { and, eq, isNotNull, ne, type SQL } from "drizzle-orm";
import { items } from "../db/schema";
import type { Database } from "../db/types";
import { hammingDistance } from "./hash";

export const DEFAULT_DUPLICATE_DISTANCE = 6;
export const MAX_DUPLICATE_DISTANCE = 64;

export function duplicateDistance() {
  const raw = process.env.DUPLICATE_MAX_DISTANCE?.trim();
  const configured = raw ? Number(raw) : Number.NaN;
  return Number.isInteger(configured) && configured >= 0 && configured <= MAX_DUPLICATE_DISTANCE
    ? configured
    : DEFAULT_DUPLICATE_DISTANCE;
}

export interface DuplicateMatch {
  id: string;
  distance: number;
}

export interface Duplicates {
  exact: string[];
  near: DuplicateMatch[];
}

export interface DuplicateOptions {
  maxDistance?: number;
  scope?: SQL;
}

export async function findExactDuplicates(
  db: Database,
  sha256: string,
  { excludeId, scope }: { excludeId?: string; scope?: SQL } = {},
) {
  const rows = await db
    .select({ id: items.id })
    .from(items)
    .where(
      and(
        eq(items.kind, "image"),
        eq(items.contentSha256, sha256),
        excludeId ? ne(items.id, excludeId) : undefined,
        scope,
      ),
    )
    .orderBy(items.createdAt);
  return rows.map((r) => r.id);
}

export async function findDuplicates(
  db: Database,
  itemId: string,
  { maxDistance = duplicateDistance(), scope }: DuplicateOptions = {},
): Promise<Duplicates> {
  const [item] = await db
    .select({ sha: items.contentSha256, hash: items.perceptualHash })
    .from(items)
    .where(and(eq(items.id, itemId), eq(items.kind, "image"), scope))
    .limit(1);
  if (!item) return { exact: [], near: [] };

  const exact = item.sha
    ? await findExactDuplicates(db, item.sha, { excludeId: itemId, scope })
    : [];
  if (!item.hash) return { exact, near: [] };

  const candidates = await db
    .select({ id: items.id, hash: items.perceptualHash })
    .from(items)
    .where(
      and(eq(items.kind, "image"), ne(items.id, itemId), isNotNull(items.perceptualHash), scope),
    );
  const exactIds = new Set(exact);
  const near = candidates
    .filter((c) => !exactIds.has(c.id))
    .map((c) => ({ id: c.id, distance: hammingDistance(item.hash!, c.hash!) }))
    .filter((c) => c.distance <= maxDistance)
    .sort((a, b) => a.distance - b.distance);
  return { exact, near };
}
