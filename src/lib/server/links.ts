import { and, desc, eq, inArray, or } from "drizzle-orm";
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { itemLinks, items } from "./db/schema";

type Db = PgAsyncDatabase<PgQueryResultHKT>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class LinkError extends Error {}

function ordered(rawA: string, rawB: string) {
  if (!UUID.test(rawA) || !UUID.test(rawB)) throw new LinkError("Item ids must be UUIDs");
  const a = rawA.toLowerCase();
  const b = rawB.toLowerCase();
  if (a === b) throw new LinkError("An item cannot be linked to itself");
  return a < b ? { itemA: a, itemB: b } : { itemA: b, itemB: a };
}

async function ownsBoth(db: Db, userId: string, itemA: string, itemB: string) {
  const owned = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.userId, userId), inArray(items.id, [itemA, itemB])));
  return owned.length === 2;
}

export async function addLink(db: Db, userId: string, a: string, b: string) {
  const pair = ordered(a, b);
  if (!(await ownsBoth(db, userId, pair.itemA, pair.itemB))) throw new LinkError("Item not found");
  await db.insert(itemLinks).values(pair).onConflictDoNothing();
}

export async function removeLink(db: Db, userId: string, a: string, b: string) {
  const { itemA, itemB } = ordered(a, b);
  if (!(await ownsBoth(db, userId, itemA, itemB))) return;
  await db.delete(itemLinks).where(and(eq(itemLinks.itemA, itemA), eq(itemLinks.itemB, itemB)));
}

export async function getRelatedItems(db: Db, userId: string, id: string) {
  return db
    .select({
      id: items.id,
      kind: items.kind,
      title: items.title,
      createdAt: itemLinks.createdAt,
    })
    .from(itemLinks)
    .innerJoin(
      items,
      and(
        eq(items.userId, userId),
        or(
          and(eq(itemLinks.itemA, id), eq(items.id, itemLinks.itemB)),
          and(eq(itemLinks.itemB, id), eq(items.id, itemLinks.itemA)),
        ),
      ),
    )
    .orderBy(desc(itemLinks.createdAt), desc(items.id));
}
