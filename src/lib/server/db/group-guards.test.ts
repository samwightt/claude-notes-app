import { describe, expect, it } from "vite-plus/test";
import { and, asc, eq, inArray } from "drizzle-orm";
import { user } from "./auth-schema";
import { items } from "./schema";
import { createTestDb, createTestUser, imageFile } from "./test-helpers";

async function setup(count = 3) {
  const db = await createTestDb();
  const userId = await createTestUser(db, "u1");
  const [group] = await db.insert(items).values({ userId, kind: "set" }).returning();
  const members = [];
  for (let i = 0; i < count; i++) {
    const [row] = await db
      .insert(items)
      .values({
        userId,
        kind: "image",
        ...imageFile(),
        groupId: group.id,
        position: i,
        originalName: `${i}`,
      })
      .returning();
    members.push(row);
  }
  const positions = async () =>
    (
      await db
        .select({ name: items.originalName, position: items.position })
        .from(items)
        .where(eq(items.groupId, group.id))
        .orderBy(asc(items.position))
    ).map((m) => [m.name, m.position]);
  return { db, userId, group, members, positions };
}

const message = (error: unknown) => (error as { cause: { message: string } }).cause.message;

describe("group guards in the database", () => {
  it("rejects a member that points at a note", async () => {
    const { db, userId, members } = await setup(1);
    const [note] = await db.insert(items).values({ userId, kind: "note" }).returning();
    const error = await db
      .update(items)
      .set({ groupId: note.id, position: 0 })
      .where(eq(items.id, members[0].id))
      .then(
        () => null,
        (e) => e,
      );
    expect(message(error)).toContain("kind set");
  });

  it("rejects a member that points at itself or at another image", async () => {
    const { db, members } = await setup(2);
    const self = db
      .update(items)
      .set({ groupId: members[0].id, position: 5 })
      .where(eq(items.id, members[0].id));
    await expect(self).rejects.toMatchObject({
      cause: { message: expect.stringContaining("kind set") },
    });
    const other = db
      .update(items)
      .set({ groupId: members[0].id, position: 5 })
      .where(eq(items.id, members[1].id));
    await expect(other).rejects.toMatchObject({
      cause: { message: expect.stringContaining("kind set") },
    });
  });

  it("rejects inserting a member into an image", async () => {
    const { db, userId, members } = await setup(1);
    await expect(
      db
        .insert(items)
        .values({ userId, kind: "image", ...imageFile(), groupId: members[0].id, position: 0 }),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining("kind set") } });
  });

  it("rejects a member in another user's group", async () => {
    const { db, group } = await setup(0);
    const stranger = await createTestUser(db, "u2");
    await expect(
      db.insert(items).values({
        userId: stranger,
        kind: "image",
        ...imageFile(),
        groupId: group.id,
        position: 0,
      }),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining("same user") } });
  });

  it("refuses to turn a set with members into another kind", async () => {
    const { db, group } = await setup(1);
    await expect(
      db.update(items).set({ kind: "note" }).where(eq(items.id, group.id)),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining("members") } });
  });

  it("allows an empty set to change kind", async () => {
    const { db, group } = await setup(0);
    await db.update(items).set({ kind: "note" }).where(eq(items.id, group.id));
    const [row] = await db.select().from(items).where(eq(items.id, group.id));
    expect(row.kind).toBe("note");
  });

  it("renumbers the group when a member is deleted directly", async () => {
    const { db, members, positions } = await setup(4);
    await db.delete(items).where(eq(items.id, members[0].id));
    expect(await positions()).toEqual([
      ["1", 0],
      ["2", 1],
      ["3", 2],
    ]);
    await db.delete(items).where(eq(items.id, members[2].id));
    expect(await positions()).toEqual([
      ["1", 0],
      ["3", 1],
    ]);
  });

  it("removes the group when its last member is deleted", async () => {
    const { db, group, members } = await setup(2);
    await db.delete(items).where(eq(items.id, members[0].id));
    await db.delete(items).where(eq(items.id, members[1].id));
    expect(await db.select().from(items).where(eq(items.id, group.id))).toEqual([]);
  });

  it("leaves other groups alone when a member is deleted", async () => {
    const { db, userId, members } = await setup(2);
    const [other] = await db.insert(items).values({ userId, kind: "set" }).returning();
    await db.insert(items).values({
      userId,
      kind: "image",
      ...imageFile(),
      groupId: other.id,
      position: 0,
      originalName: "x",
    });
    await db.delete(items).where(eq(items.id, members[0].id));
    const rows = await db
      .select()
      .from(items)
      .where(and(eq(items.groupId, other.id)));
    expect(rows.map((r) => r.position)).toEqual([0]);
  });

  it("deletes members with the user", async () => {
    const { db, userId, group } = await setup(2);
    await db.delete(user).where(eq(user.id, userId));
    expect(await db.select().from(items).where(eq(items.id, group.id))).toEqual([]);
  });

  it("renumbers after deleting several members in one statement", async () => {
    const { db, members, positions } = await setup(5);
    await db.delete(items).where(inArray(items.id, [members[0].id, members[3].id]));
    expect(await positions()).toEqual([
      ["1", 0],
      ["2", 1],
      ["4", 2],
    ]);
  });

  it("deletes every member and the group in one statement", async () => {
    const { db, group, members } = await setup(2);
    await db.delete(items).where(inArray(items.id, [group.id, ...members.map((m) => m.id)]));
    expect(await db.select().from(items)).toEqual([]);
  });
});
