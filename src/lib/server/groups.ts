import { and, asc, count, eq, gt, sql } from "drizzle-orm";
import { USER_SOURCE } from "../item-events";
import { library } from "./library";
import { items } from "./db/schema";
import type { Executor as Db } from "./db/types";

type Item = typeof items.$inferSelect;

export class GroupError extends Error {
  constructor(
    message: string,
    readonly status: 400 | 404 | 409 = 400,
  ) {
    super(message);
  }
}

async function requireSet(db: Db, userId: string, id: string, lock = false) {
  const query = db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.id, id)));
  const [row] = await (lock ? query.for("update") : query);
  if (!row || row.kind !== "set") throw new GroupError("Group not found", 404);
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

async function writeOrder(db: Db, userId: string, groupId: string, ids: string[]) {
  for (const [i, id] of ids.entries()) {
    await db
      .update(items)
      .set({ position: -i - 1 })
      .where(and(eq(items.userId, userId), eq(items.id, id)));
  }
  await db
    .update(items)
    .set({ position: sql`-${items.position} - 1` })
    .where(and(eq(items.userId, userId), eq(items.groupId, groupId)));
}

async function memberIds(db: Db, userId: string, groupId: string) {
  const members = await db
    .select({ id: items.id })
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.groupId, groupId)))
    .orderBy(asc(items.position));
  return members.map((m) => m.id);
}

export async function renumberGroup(db: Db, userId: string, id: string) {
  await writeOrder(db, userId, id, await memberIds(db, userId, id));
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
      .where(and(eq(items.userId, userId), eq(items.id, imageId)))
      .for("update");
    if (!image) throw new GroupError("Image not found", 404);
    if (image.kind !== "image") throw new GroupError("Only images can join a group");
    if (image.groupId) throw new GroupError("Image is already in a group", 409);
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
    await library(tx, userId).events.record(imageId, {
      kind: "added_to_group",
      source: USER_SOURCE,
    });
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
    await assertStillIn(tx, userId, imageId, image.groupId);
    await tx
      .update(items)
      .set({ groupId: null, position: null })
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    await renumberGroup(tx, userId, image.groupId);
    if ((await memberCount(tx, userId, image.groupId)) === 0) {
      await tx.delete(items).where(and(eq(items.userId, userId), eq(items.id, image.groupId)));
    }
  });
}

async function assertStillIn(db: Db, userId: string, imageId: string, groupId: string) {
  const [current] = await db
    .select()
    .from(items)
    .where(and(eq(items.userId, userId), eq(items.id, imageId)))
    .for("update");
  if (current?.groupId !== groupId) throw new GroupError("Image changed groups; retry", 409);
}

export async function moveInGroup(db: Db, userId: string, imageId: string, position: number) {
  if (!Number.isInteger(position)) throw new GroupError("Position must be an integer");
  await db.transaction(async (tx) => {
    const [image] = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, imageId)));
    if (!image) throw new GroupError("Image not found", 404);
    if (!image.groupId) throw new GroupError("Image is not in a group");
    const groupId = image.groupId;
    await requireSet(tx, userId, groupId, true);
    await assertStillIn(tx, userId, imageId, groupId);
    const ids = await memberIds(tx, userId, groupId);
    ids.splice(ids.indexOf(imageId), 1);
    ids.splice(Math.min(Math.max(position, 0), ids.length), 0, imageId);
    await writeOrder(tx, userId, groupId, ids);
  });
}

export async function appendToGroup(
  db: Db,
  userId: string,
  targetId: string,
  imageId: string,
  position?: number,
) {
  if (targetId === imageId) throw new GroupError("Cannot group an image with itself");
  return db.transaction(async (tx) => {
    const [target] = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, targetId)));
    if (!target) throw new GroupError("Group not found", 404);
    if (target.kind === "set") {
      await addMember(tx, userId, targetId, imageId, position);
      return targetId;
    }
    if (target.kind !== "image" || target.groupId) {
      throw new GroupError("Target must be an image that is not in a group, or a group");
    }
    const [image] = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), eq(items.id, imageId)))
      .for("update");
    if (!image) throw new GroupError("Image not found", 404);
    if (image.kind !== "image") throw new GroupError("Only images can join a group");
    if (image.groupId) throw new GroupError("Image is already in a group", 409);
    const group = await createGroup(tx, userId);
    await addMember(tx, userId, group.id, targetId);
    await addMember(
      tx,
      userId,
      group.id,
      imageId,
      position === undefined ? undefined : Math.max(position, 0),
    );
    return group.id;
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
