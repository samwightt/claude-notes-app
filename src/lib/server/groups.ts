import { and, asc, count, eq, gt, inArray, isNull, sql } from "drizzle-orm";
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

export const MAX_GROUP_BATCH = 200;

export async function groupMany(db: Db, userId: string, imageIds: string[]) {
  const ids = [...new Set(imageIds)];
  if (ids.length < 2) throw new GroupError("Select at least two images to group them");
  if (ids.length > MAX_GROUP_BATCH)
    throw new GroupError(`Group at most ${MAX_GROUP_BATCH} images at once`);
  return db.transaction(async (tx) => {
    const rows = await tx
      .select()
      .from(items)
      .where(and(eq(items.userId, userId), isNull(items.deletedAt), inArray(items.id, ids)))
      .orderBy(items.id)
      .for("update");
    const byId = new Map(rows.map((row) => [row.id, row]));
    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length > 0) throw new GroupError(`Not found: ${missing.join(", ")}`, 404);
    const notImages = ids.filter((id) => byId.get(id)!.kind !== "image");
    if (notImages.length > 0)
      throw new GroupError(`Only images can be grouped: ${notImages.join(", ")}`);
    const groupIds = [
      ...new Set(ids.map((id) => byId.get(id)!.groupId).filter((g): g is string => !!g)),
    ];
    if (groupIds.length > 1) {
      throw new GroupError("The selection spans more than one existing group", 409);
    }
    const groupId = groupIds[0] ?? (await createGroup(tx, userId)).id;
    const joining = ids.filter((id) => byId.get(id)!.groupId !== groupId);
    if (joining.length === 0)
      throw new GroupError("Those images are already in the same group", 409);
    for (const id of joining) await addMember(tx, userId, groupId, id);
    return { groupId, grouped: joining };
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
