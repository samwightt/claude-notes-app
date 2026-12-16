import { describe, expect, it } from "vite-plus/test";
import {
  GroupError,
  addMember,
  createGroup,
  deleteGroup,
  getGroup,
  groupCover,
  memberCount,
  removeMember,
  renumberGroup,
} from "./groups";
import { items } from "./db/schema";
import { eq } from "drizzle-orm";
import { createTestDb } from "./db/test-helpers";

async function setup(imageCount = 3) {
  const db = await createTestDb();
  const group = await createGroup(db, { title: "Comic" });
  const images = [];
  for (let i = 0; i < imageCount; i++) {
    const [row] = await db
      .insert(items)
      .values({ kind: "image", originalName: `${i}.png` })
      .returning();
    images.push(row);
  }
  return { db, group, images };
}

const names = (members: { originalName: string | null }[]) => members.map((m) => m.originalName);

describe("groups", () => {
  it("creates a set with its own title and body", async () => {
    const db = await createTestDb();
    const group = await createGroup(db, { title: "Trip", body: "notes" });
    expect(group).toMatchObject({ kind: "set", title: "Trip", body: "notes", groupId: null });
  });

  it("returns members in position order, with the first as cover", async () => {
    const { db, group, images } = await setup();
    for (const image of images) await addMember(db, group.id, image.id);
    const result = await getGroup(db, group.id);
    expect(names(result!.members)).toEqual(["0.png", "1.png", "2.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
    expect((await groupCover(db, group.id))?.id).toBe(images[0].id);
    expect(await memberCount(db, group.id)).toBe(3);
  });

  it("inserts at a position and keeps positions dense", async () => {
    const { db, group, images } = await setup();
    await addMember(db, group.id, images[0].id);
    await addMember(db, group.id, images[1].id);
    await addMember(db, group.id, images[2].id, 0);
    const result = await getGroup(db, group.id);
    expect(names(result!.members)).toEqual(["2.png", "0.png", "1.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
    expect((await groupCover(db, group.id))?.id).toBe(images[2].id);
  });

  it("clamps out-of-range positions", async () => {
    const { db, group, images } = await setup(2);
    await addMember(db, group.id, images[0].id, 99);
    await addMember(db, group.id, images[1].id, -5);
    expect(names((await getGroup(db, group.id))!.members)).toEqual(["1.png", "0.png"]);
  });

  it("renumbers after removing a member and moves the cover", async () => {
    const { db, group, images } = await setup();
    for (const image of images) await addMember(db, group.id, image.id);
    await removeMember(db, images[0].id);
    const result = await getGroup(db, group.id);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1]);
    expect((await groupCover(db, group.id))?.id).toBe(images[1].id);
    const [removed] = await db.select().from(items).where(eq(items.id, images[0].id));
    expect([removed.groupId, removed.position]).toEqual([null, null]);
  });

  it("closes gaps with renumberGroup", async () => {
    const { db, group, images } = await setup();
    for (const image of images) await addMember(db, group.id, image.id);
    await db.update(items).set({ position: 7 }).where(eq(items.id, images[1].id));
    await db.update(items).set({ position: 20 }).where(eq(items.id, images[2].id));
    await renumberGroup(db, group.id);
    const result = await getGroup(db, group.id);
    expect(names(result!.members)).toEqual(["0.png", "1.png", "2.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
  });

  it("reports an empty group", async () => {
    const { db, group } = await setup(0);
    expect((await getGroup(db, group.id))!.members).toEqual([]);
    expect(await groupCover(db, group.id)).toBeNull();
    expect(await memberCount(db, group.id)).toBe(0);
  });

  it("returns null for ids that are not sets", async () => {
    const { db, images } = await setup(1);
    expect(await getGroup(db, images[0].id)).toBeNull();
    expect(await getGroup(db, crypto.randomUUID())).toBeNull();
  });

  it("rejects non-integer positions", async () => {
    const { db, group, images } = await setup(1);
    await expect(addMember(db, group.id, images[0].id, 1.5)).rejects.toThrow(GroupError);
    await expect(addMember(db, group.id, images[0].id, NaN)).rejects.toThrow(GroupError);
  });

  it("keeps positions consistent when adds run concurrently", async () => {
    const { db, group, images } = await setup(4);
    await Promise.allSettled(images.map((image) => addMember(db, group.id, image.id)));
    const result = await getGroup(db, group.id);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2, 3]);
  });

  it("keeps an image out of two groups", async () => {
    const { db, group, images } = await setup(1);
    const other = await createGroup(db);
    await addMember(db, group.id, images[0].id);
    await expect(addMember(db, other.id, images[0].id)).rejects.toThrow(GroupError);
  });

  it("refuses to nest sets or group notes", async () => {
    const { db, group } = await setup(0);
    const other = await createGroup(db);
    const [note] = await db.insert(items).values({ kind: "note", body: "x" }).returning();
    await expect(addMember(db, group.id, other.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, group.id, note.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, note.id, note.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, group.id, crypto.randomUUID())).rejects.toThrow(GroupError);
  });

  it("enforces the invariants in the database too", async () => {
    const { db, group, images } = await setup(2);
    const other = await createGroup(db);
    const rejected = { cause: { message: expect.stringContaining("") } };
    await expect(
      db.update(items).set({ groupId: group.id }).where(eq(items.id, images[0].id)),
    ).rejects.toMatchObject(rejected);
    await expect(
      db.update(items).set({ groupId: group.id, position: 0 }).where(eq(items.id, other.id)),
    ).rejects.toMatchObject(rejected);
    await db
      .update(items)
      .set({ groupId: group.id, position: 0 })
      .where(eq(items.id, images[0].id));
    await expect(
      db.update(items).set({ groupId: group.id, position: 0 }).where(eq(items.id, images[1].id)),
    ).rejects.toMatchObject({ cause: { message: expect.stringContaining("duplicate key") } });
  });

  it("ungroups members when a set is deleted and keeps their files", async () => {
    const { db, group, images } = await setup(2);
    for (const image of images) await addMember(db, group.id, image.id);
    await deleteGroup(db, group.id);
    expect(await getGroup(db, group.id)).toBeNull();
    const rows = await db.select().from(items).where(eq(items.kind, "image"));
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.groupId === null && r.position === null)).toBe(true);
  });

  it("refuses to delete something that is not a set", async () => {
    const { db, images } = await setup(1);
    await expect(deleteGroup(db, images[0].id)).rejects.toThrow(GroupError);
  });
});
