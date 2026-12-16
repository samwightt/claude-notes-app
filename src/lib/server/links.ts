import { and, desc, eq, or } from "drizzle-orm";
import type { drizzle } from "drizzle-orm/node-postgres";
import { itemLinks, items } from "./db/schema";

type Db = Pick<ReturnType<typeof drizzle>, "insert" | "delete" | "select">;

export class LinkError extends Error {}

function ordered(a: string, b: string) {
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
