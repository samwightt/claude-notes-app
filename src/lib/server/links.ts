import { and, desc, eq, or } from "drizzle-orm";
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

export async function addLink(db: Db, a: string, b: string) {
  await db.insert(itemLinks).values(ordered(a, b)).onConflictDoNothing();
}

export async function removeLink(db: Db, a: string, b: string) {
  const { itemA, itemB } = ordered(a, b);
  await db.delete(itemLinks).where(and(eq(itemLinks.itemA, itemA), eq(itemLinks.itemB, itemB)));
}

export async function getRelatedItems(db: Db, id: string) {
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
      or(
        and(eq(itemLinks.itemA, id), eq(items.id, itemLinks.itemB)),
        and(eq(itemLinks.itemB, id), eq(items.id, itemLinks.itemA)),
      ),
    )
    .orderBy(desc(itemLinks.createdAt), desc(items.id));
}
