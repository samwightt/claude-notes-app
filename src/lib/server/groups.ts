import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import type { PgAsyncDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { items } from "./db/schema";

type Db = PgAsyncDatabase<PgQueryResultHKT, any>;
type Item = typeof items.$inferSelect;

export class GroupError extends Error {}

async function requireSet(db: Db, userId: string, id: string, lock = false) {
  const query = db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.id, id)));
  const [row] = await (lock ? query.for("update") : query);
  if (!row || row.kind !== "set") throw new GroupError("Group not found");
  return row;
}

export async function createGroup(
  db: Db,
  userId: string,
  values: { title?: string | null; body?: string | null } = {},
) {
  const [row] = await db
    .insert(items)
    .values({ userId, kind: "set", title: values.title, body: values.body })
    .returning();
  return row;
}

export async function getGroup(db: Db, userId: string, id: string) {
  const [group] = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.id, id), eq(items.kind, "set")));
  if (!group) return null;
  const members = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.groupId, id)))
    .orderBy(asc(items.position));
  return { group, members };
}

export async function groupCover(db: Db, userId: string, id: string): Promise<Item | null> {
  const [cover] = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.groupId, id), eq(items.position, 0)));
  return cover ?? null;
}

export async function memberCount(db: Db, userId: string, id: string) {
  const [row] = await db
    .select({ n: count() })
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.groupId, id)));
  return row.n;
}

export async function renumberGroup(db: Db, userId: string, id: string) {
  await db.execute(sql`
    update ${items} as i set "position" = -r.n - 1
    from (
      select id, (row_number() over (order by "position") - 1)::int as n
      from ${items} where "groupId" = ${id} and "userId" = ${userId}
    ) r
    where i.id = r.id`);
  await db
    .update(items)
    .set({ position: sql`-${items.position} - 1` })
    .where(and(eq(items.userId, userId), eq(items.groupId, id)));
}

export async function addMember(
  db: Db,
  userId: string,
  groupId: string,
  imageId: string,
  position?: number,
) {
  if (position !== undefined && !Number.isInteger(position)) {
    throw new GroupError("Position must be an integer");
  }
  await db.transaction(async (tx) => {
    await requireSet(tx, userId, groupId, true);
    const [image] = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    if (!image || image.kind !== "image") throw new GroupError("Only images can join a group");
    if (image.groupId) throw new GroupError("Image is already in a group");
    const size = await memberCount(tx, userId, groupId);
    const at = position === undefined ? size : Math.min(Math.max(position, 0), size);
    await tx
      .update(items)
      .set({ position: sql`${items.position} + 1000000` })
      .where(and(eq(items.userId, userId), eq(items.groupId, groupId), gt(items.position, at - 1)));
    await tx
      .update(items)
      .set({ groupId, position: at })
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    await renumberGroup(tx, userId, groupId);
  });
}

export async function removeMember(db: Db, userId: string, imageId: string) {
  await db.transaction(async (tx) => {
    const [image] = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    if (!image?.groupId) return;
    await requireSet(tx, userId, image.groupId, true);
    await tx
      .update(items)
      .set({ groupId: null, position: null })
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    await renumberGroup(tx, userId, image.groupId);
  });
}

export async function deleteGroup(db: Db, userId: string, id: string) {
  await db.transaction(async (tx) => {
    await requireSet(tx, userId, id, true);
    await tx
      .update(items)
      .set({ groupId: null, position: null })
      .where(and(eq(items.userId, userId), eq(items.groupId, id)));
    await tx.delete(items).where(and(eq(items.userId, userId), eq(items.id, id)));
  });
}
