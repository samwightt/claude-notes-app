import { describe, expect, it } from "vite-plus/test";
import {
  GroupError,
  addMember,
  appendToGroup,
  moveInGroup,
  createGroup,
  deleteGroup,
  getGroup,
  groupCover,
  memberCount,
  removeMember,
  renumberGroup,
} from "./groups";
import { library } from "./library";
import { items } from "./db/schema";
import { eq } from "drizzle-orm";
import { createTestDb, createTestUser, imageFile } from "./db/test-helpers";

async function setup(imageCount = 3) {
  const db = await createTestDb();
  const user = await createTestUser(db, "u1");
  const group = await createGroup(db, user, { title: "Comic" });
  const images = [];
  for (let i = 0; i < imageCount; i++) {
    const [row] = await db
      .insert(items)
      .values({ userId: user, kind: "image", ...imageFile(), originalName: `${i}.png` })
      .returning();
    images.push(row);
  }
  return { db, user, group, images };
}

const names = (members: { originalName: string | null }[]) => members.map((m) => m.originalName);

describe("group history", () => {
  it("records that the user added an image to a group", async () => {
    const { db, user, group, images } = await setup(1);
    await addMember(db, user, group.id, images[0].id);
    const events = await library(db, user).events.list(images[0].id);
    expect(events.map((e) => [e.kind, e.source])).toEqual([["added_to_group", "user"]]);
  });

  it("records nothing when the add is rejected", async () => {
    const { db, user, group, images } = await setup(1);
    await addMember(db, user, group.id, images[0].id);
    await expect(addMember(db, user, group.id, images[0].id)).rejects.toBeInstanceOf(GroupError);
    expect(await library(db, user).events.list(images[0].id)).toHaveLength(1);
  });
});

describe("groups", () => {
  it("creates a set with its own title and body", async () => {
    const db = await createTestDb();
    const user = await createTestUser(db, "u1");
    const group = await createGroup(db, user, { title: "Trip", body: "notes" });
    expect(group).toMatchObject({ kind: "set", title: "Trip", body: "notes", groupId: null });
  });

  it("returns members in position order, with the first as cover", async () => {
    const { db, user, group, images } = await setup();
    for (const image of images) await addMember(db, user, group.id, image.id);
    const result = await getGroup(db, user, group.id);
    expect(names(result!.members)).toEqual(["0.png", "1.png", "2.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
    expect((await groupCover(db, user, group.id))?.id).toBe(images[0].id);
    expect(await memberCount(db, user, group.id)).toBe(3);
  });

  it("inserts at a position and keeps positions dense", async () => {
    const { db, user, group, images } = await setup();
    await addMember(db, user, group.id, images[0].id);
    await addMember(db, user, group.id, images[1].id);
    await addMember(db, user, group.id, images[2].id, 0);
    const result = await getGroup(db, user, group.id);
    expect(names(result!.members)).toEqual(["2.png", "0.png", "1.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
    expect((await groupCover(db, user, group.id))?.id).toBe(images[2].id);
  });

  it("clamps out-of-range positions", async () => {
    const { db, user, group, images } = await setup(2);
    await addMember(db, user, group.id, images[0].id, 99);
    await addMember(db, user, group.id, images[1].id, -5);
    expect(names((await getGroup(db, user, group.id))!.members)).toEqual(["1.png", "0.png"]);
  });

  it("renumbers after removing a member and moves the cover", async () => {
    const { db, user, group, images } = await setup();
    for (const image of images) await addMember(db, user, group.id, image.id);
    await removeMember(db, user, images[0].id);
    const result = await getGroup(db, user, group.id);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1]);
    expect((await groupCover(db, user, group.id))?.id).toBe(images[1].id);
    const [removed] = await db.select().from(items).where(eq(items.id, images[0].id));
    expect([removed.groupId, removed.position]).toEqual([null, null]);
  });

  it("closes gaps with renumberGroup", async () => {
    const { db, user, group, images } = await setup();
    for (const image of images) await addMember(db, user, group.id, image.id);
    await db.update(items).set({ position: 7 }).where(eq(items.id, images[1].id));
    await db.update(items).set({ position: 20 }).where(eq(items.id, images[2].id));
    await renumberGroup(db, user, group.id);
    const result = await getGroup(db, user, group.id);
    expect(names(result!.members)).toEqual(["0.png", "1.png", "2.png"]);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2]);
  });

  it("reports an empty group", async () => {
    const { db, user, group } = await setup(0);
    expect((await getGroup(db, user, group.id))!.members).toEqual([]);
    expect(await groupCover(db, user, group.id)).toBeNull();
    expect(await memberCount(db, user, group.id)).toBe(0);
  });

  it("returns null for ids that are not sets", async () => {
    const { db, user, images } = await setup(1);
    expect(await getGroup(db, user, images[0].id)).toBeNull();
    expect(await getGroup(db, user, crypto.randomUUID())).toBeNull();
  });

  it("rejects non-integer positions", async () => {
    const { db, user, group, images } = await setup(1);
    await expect(addMember(db, user, group.id, images[0].id, 1.5)).rejects.toThrow(GroupError);
    await expect(addMember(db, user, group.id, images[0].id, NaN)).rejects.toThrow(GroupError);
  });

  it("keeps positions consistent when adds run concurrently", async () => {
    const { db, user, group, images } = await setup(4);
    await Promise.allSettled(images.map((image) => addMember(db, user, group.id, image.id)));
    const result = await getGroup(db, user, group.id);
    expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2, 3]);
  });

  it("keeps an image out of two groups", async () => {
    const { db, user, group, images } = await setup(1);
    const other = await createGroup(db, user);
    await addMember(db, user, group.id, images[0].id);
    await expect(addMember(db, user, other.id, images[0].id)).rejects.toThrow(GroupError);
  });

  it("refuses to nest sets or group notes", async () => {
    const { db, user, group } = await setup(0);
    const other = await createGroup(db, user);
    const [note] = await db
      .insert(items)
      .values({ userId: user, kind: "note", body: "x" })
      .returning();
    await expect(addMember(db, user, group.id, other.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, user, group.id, note.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, user, note.id, note.id)).rejects.toThrow(GroupError);
    await expect(addMember(db, user, group.id, crypto.randomUUID())).rejects.toThrow(GroupError);
  });

  it("enforces the invariants in the database too", async () => {
    const { db, user, group, images } = await setup(2);
    const other = await createGroup(db, user);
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
    const { db, user, group, images } = await setup(2);
    for (const image of images) await addMember(db, user, group.id, image.id);
    await deleteGroup(db, user, group.id);
    expect(await getGroup(db, user, group.id)).toBeNull();
    const rows = await db.select().from(items).where(eq(items.kind, "image"));
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.groupId === null && r.position === null)).toBe(true);
  });

  it("refuses to delete something that is not a set", async () => {
    const { db, user, images } = await setup(1);
    await expect(deleteGroup(db, user, images[0].id)).rejects.toThrow(GroupError);
  });

  it("keeps groups private to their owner", async () => {
    const { db, group, images } = await setup(2);
    const other = await createTestUser(db, "u2");
    await addMember(db, "u1", group.id, images[0].id);
    expect(await getGroup(db, other, group.id)).toBeNull();
    expect(await groupCover(db, other, group.id)).toBeNull();
    expect(await memberCount(db, other, group.id)).toBe(0);
    await expect(deleteGroup(db, other, group.id)).rejects.toThrow(GroupError);
    await removeMember(db, other, images[0].id);
    expect((await getGroup(db, "u1", group.id))!.members).toHaveLength(1);
  });

  it("does not let a user group another user's images or use another user's group", async () => {
    const { db, group, images } = await setup(1);
    const other = await createTestUser(db, "u2");
    const theirs = await createGroup(db, other);
    await expect(addMember(db, other, group.id, images[0].id)).rejects.toThrow(GroupError);
    await expect(addMember(db, other, theirs.id, images[0].id)).rejects.toThrow(GroupError);
    await expect(addMember(db, "u1", theirs.id, images[0].id)).rejects.toThrow(GroupError);
  });

  it("scopes append, move and remove to the owner", async () => {
    const { db, user, group, images } = await setup(2);
    const other = await createTestUser(db, "u2");
    await addMember(db, user, group.id, images[0].id);
    await addMember(db, user, group.id, images[1].id);
    await expect(appendToGroup(db, other, group.id, images[0].id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(appendToGroup(db, other, images[0].id, images[1].id)).rejects.toMatchObject({
      status: 404,
    });
    await expect(moveInGroup(db, other, images[0].id, 1)).rejects.toMatchObject({ status: 404 });
    await removeMember(db, other, images[0].id);
    expect(names((await getGroup(db, user, group.id))!.members)).toEqual(["0.png", "1.png"]);
  });

  describe("appendToGroup", () => {
    it("turns a single image into a set of two, target first", async () => {
      const { db, user, images } = await setup(2);
      const groupId = await appendToGroup(db, user, images[0].id, images[1].id);
      const result = await getGroup(db, user, groupId);
      expect(names(result!.members)).toEqual(["0.png", "1.png"]);
      expect(result!.members.map((m) => m.position)).toEqual([0, 1]);
    });

    it("inserts the new image at a position in a new set", async () => {
      const { db, user, images } = await setup(2);
      const groupId = await appendToGroup(db, user, images[0].id, images[1].id, 0);
      expect(names((await getGroup(db, user, groupId))!.members)).toEqual(["1.png", "0.png"]);
    });

    it("appends to, and inserts into, an existing set", async () => {
      const { db, user, group, images } = await setup(3);
      await addMember(db, user, group.id, images[0].id);
      expect(await appendToGroup(db, user, group.id, images[1].id)).toBe(group.id);
      await appendToGroup(db, user, group.id, images[2].id, 1);
      expect(names((await getGroup(db, user, group.id))!.members)).toEqual([
        "0.png",
        "2.png",
        "1.png",
      ]);
    });

    it("rejects missing targets, self, grouped images and notes", async () => {
      const { db, user, group, images } = await setup(3);
      await addMember(db, user, group.id, images[0].id);
      const [note] = await db.insert(items).values({ userId: user, kind: "note" }).returning();
      await expect(
        appendToGroup(db, user, crypto.randomUUID(), images[1].id),
      ).rejects.toMatchObject({
        status: 404,
      });
      await expect(appendToGroup(db, user, images[1].id, images[1].id)).rejects.toBeInstanceOf(
        GroupError,
      );
      await expect(appendToGroup(db, user, images[1].id, images[0].id)).rejects.toMatchObject({
        status: 409,
      });
      await expect(appendToGroup(db, user, images[0].id, images[1].id)).rejects.toBeInstanceOf(
        GroupError,
      );
      await expect(appendToGroup(db, user, note.id, images[1].id)).rejects.toBeInstanceOf(
        GroupError,
      );
      await expect(appendToGroup(db, user, images[1].id, note.id)).rejects.toBeInstanceOf(
        GroupError,
      );
    });

    it("leaves no set behind when the add fails", async () => {
      const { db, user, group, images } = await setup(2);
      await addMember(db, user, group.id, images[1].id);
      await expect(appendToGroup(db, user, images[0].id, images[1].id)).rejects.toBeInstanceOf(
        GroupError,
      );
      const sets = await db.select().from(items).where(eq(items.kind, "set"));
      expect(sets.map((x) => x.id)).toEqual([group.id]);
    });
  });

  describe("moveInGroup", () => {
    it("moves forward and backward keeping positions dense", async () => {
      const { db, user, group, images } = await setup(4);
      for (const image of images) await addMember(db, user, group.id, image.id);
      await moveInGroup(db, user, images[0].id, 2);
      expect(names((await getGroup(db, user, group.id))!.members)).toEqual([
        "1.png",
        "2.png",
        "0.png",
        "3.png",
      ]);
      await moveInGroup(db, user, images[3].id, 0);
      const result = await getGroup(db, user, group.id);
      expect(names(result!.members)).toEqual(["3.png", "1.png", "2.png", "0.png"]);
      expect(result!.members.map((m) => m.position)).toEqual([0, 1, 2, 3]);
    });

    it("clamps out-of-range positions", async () => {
      const { db, user, group, images } = await setup(3);
      for (const image of images) await addMember(db, user, group.id, image.id);
      await moveInGroup(db, user, images[0].id, 99);
      await moveInGroup(db, user, images[2].id, -4);
      expect(names((await getGroup(db, user, group.id))!.members)).toEqual([
        "2.png",
        "1.png",
        "0.png",
      ]);
    });

    it("rejects ungrouped images and bad positions", async () => {
      const { db, user, images } = await setup(1);
      await expect(moveInGroup(db, user, images[0].id, 0)).rejects.toBeInstanceOf(GroupError);
      await expect(moveInGroup(db, user, images[0].id, 1.5)).rejects.toBeInstanceOf(GroupError);
    });
  });

  it("deletes a set when its last member is removed", async () => {
    const { db, user, group, images } = await setup(2);
    await addMember(db, user, group.id, images[0].id);
    await addMember(db, user, group.id, images[1].id);
    await removeMember(db, user, images[0].id);
    expect(await getGroup(db, user, group.id)).not.toBeNull();
    await removeMember(db, user, images[1].id);
    expect(await getGroup(db, user, group.id)).toBeNull();
    const [kept] = await db.select().from(items).where(eq(items.id, images[1].id));
    expect(kept.groupId).toBeNull();
  });

  it("404s for images that do not exist", async () => {
    const { db, user, group } = await setup(0);
    await expect(addMember(db, user, group.id, crypto.randomUUID())).rejects.toMatchObject({
      status: 404,
    });
    await expect(moveInGroup(db, user, crypto.randomUUID(), 0)).rejects.toMatchObject({
      status: 404,
    });
    await expect(appendToGroup(db, user, group.id, crypto.randomUUID())).rejects.toMatchObject({
      status: 404,
    });
  });

  it("serializes concurrent moves and removes in one group", async () => {
    const { db, user, group, images } = await setup(4);
    for (const image of images) await addMember(db, user, group.id, image.id);
    await Promise.all([
      moveInGroup(db, user, images[0].id, 3),
      moveInGroup(db, user, images[3].id, 0),
      removeMember(db, user, images[1].id),
    ]);
    const members = (await getGroup(db, user, group.id))!.members;
    expect(members.map((m) => m.position)).toEqual([0, 1, 2]);
    expect(new Set(members.map((m) => m.id)).size).toBe(3);
  });

  it("ignores removing an image that is not grouped", async () => {
    const { db, user, images } = await setup(1);
    await removeMember(db, user, images[0].id);
    expect(await db.select().from(items)).toHaveLength(2);
  });
});
