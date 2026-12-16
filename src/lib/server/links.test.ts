import { eq } from "drizzle-orm";
import { describe, expect, it } from "vite-plus/test";
import { itemLinks, items } from "./db/schema";
import { createTestDb, createTestUser, imageFile } from "./db/test-helpers";
import { addLink, getRelatedItems, LinkError, removeLink } from "./links";

const LOW = "00000000-0000-4000-8000-000000000001";
const MID = "00000000-0000-4000-8000-000000000002";
const USER = "u1";
const HIGH = "00000000-0000-4000-8000-000000000003";

async function setup() {
  const db = await createTestDb();
  const userId = await createTestUser(db, USER);
  await db.insert(items).values([
    { id: LOW, userId, kind: "note", title: "Low" },
    { id: MID, userId, kind: "image", ...imageFile(), title: "Mid" },
    { id: HIGH, userId, kind: "note", title: "High" },
  ]);
  return db;
}

async function rows(db: Awaited<ReturnType<typeof setup>>) {
  return db.select().from(itemLinks);
}

describe("links", () => {
  it.each([
    [LOW, MID],
    [MID, LOW],
  ])("shows each side as related to the other (%s, %s)", async (x, y) => {
    const db = await setup();
    await addLink(db, USER, x, y);
    const [row] = await rows(db);
    const lowSide = await getRelatedItems(db, USER, LOW);
    const midSide = await getRelatedItems(db, USER, MID);
    expect(lowSide).toEqual([{ id: MID, kind: "image", title: "Mid", createdAt: row.createdAt }]);
    expect(midSide).toEqual([{ id: LOW, kind: "note", title: "Low", createdAt: row.createdAt }]);
  });

  it("creates one row however often or in whichever order it links, keeping the first createdAt", async () => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    const [first] = await rows(db);
    await addLink(db, USER, LOW, MID);
    await addLink(db, USER, MID, LOW);
    const all = await rows(db);
    expect(all).toHaveLength(1);
    expect(all[0]).toEqual(first);
    expect(first.itemA).toBe(LOW);
    expect(first.itemB).toBe(MID);
  });

  it("treats ids case-insensitively", async () => {
    const db = await setup();
    await addLink(db, USER, MID.toUpperCase(), LOW);
    await addLink(db, USER, LOW, MID);
    expect(await rows(db)).toHaveLength(1);
    await expect(addLink(db, USER, LOW.toUpperCase(), LOW)).rejects.toBeInstanceOf(LinkError);
  });

  it("rejects linking an item to itself", async () => {
    const db = await setup();
    await expect(addLink(db, USER, LOW, LOW)).rejects.toBeInstanceOf(LinkError);
    await expect(removeLink(db, USER, LOW, LOW)).rejects.toBeInstanceOf(LinkError);
    expect(await rows(db)).toEqual([]);
  });

  it("rejects ids that are not UUIDs", async () => {
    const db = await setup();
    await expect(addLink(db, USER, LOW, "nope")).rejects.toBeInstanceOf(LinkError);
  });

  it("rejects self-links and unordered rows at the database level", async () => {
    const db = await setup();
    await expect(db.insert(itemLinks).values({ itemA: MID, itemB: MID })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("item_links_ordered") },
    });
    await expect(db.insert(itemLinks).values({ itemA: MID, itemB: LOW })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("item_links_ordered") },
    });
  });

  it("rejects links to items that do not exist", async () => {
    const db = await setup();
    await expect(
      addLink(db, USER, LOW, "ffffffff-0000-4000-8000-000000000000"),
    ).rejects.toBeInstanceOf(LinkError);
  });

  it("removes a link from both sides in either order and leaves other links", async () => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    await addLink(db, USER, LOW, HIGH);
    await removeLink(db, USER, MID, LOW);
    expect(await getRelatedItems(db, USER, MID)).toEqual([]);
    expect((await getRelatedItems(db, USER, LOW)).map((r) => r.id)).toEqual([HIGH]);
  });

  it("ignores removing a link that does not exist", async () => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    await removeLink(db, USER, LOW, HIGH);
    expect(await rows(db)).toHaveLength(1);
  });

  it("returns nothing for an unlinked item and never the item itself", async () => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    expect(await getRelatedItems(db, USER, HIGH)).toEqual([]);
    expect((await getRelatedItems(db, USER, LOW)).map((r) => r.id)).not.toContain(LOW);
  });

  it("lists the newest link first", async () => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    await addLink(db, USER, LOW, HIGH);
    await db
      .update(itemLinks)
      .set({ createdAt: new Date("2020-01-01") })
      .where(eq(itemLinks.itemB, MID));
    await db
      .update(itemLinks)
      .set({ createdAt: new Date("2021-01-01") })
      .where(eq(itemLinks.itemB, HIGH));
    const related = await getRelatedItems(db, USER, LOW);
    expect(related.map((r) => r.id)).toEqual([HIGH, MID]);
    expect(related[0].createdAt).toEqual(new Date("2021-01-01"));
  });

  it.each([LOW, MID, HIGH])("removes only the links of a deleted item (%s)", async (gone) => {
    const db = await setup();
    await addLink(db, USER, LOW, MID);
    await addLink(db, USER, MID, HIGH);
    await db.delete(items).where(eq(items.id, gone));
    const remaining = await rows(db);
    expect(remaining.every((r) => r.itemA !== gone && r.itemB !== gone)).toBe(true);
    expect(await db.select().from(items)).toHaveLength(2);
    expect(remaining).toHaveLength(gone === MID ? 0 : 1);
  });

  it("does not link or reveal items across users", async () => {
    const db = await setup();
    const other = await createTestUser(db, "u2");
    const theirs = "00000000-0000-4000-8000-0000000000aa";
    await db.insert(items).values({ id: theirs, userId: other, kind: "note", title: "Theirs" });
    await expect(addLink(db, USER, LOW, theirs)).rejects.toBeInstanceOf(LinkError);
    await expect(addLink(db, other, LOW, theirs)).rejects.toBeInstanceOf(LinkError);
    expect(await rows(db)).toEqual([]);

    await addLink(db, USER, LOW, MID);
    expect(await getRelatedItems(db, other, LOW)).toEqual([]);
    await removeLink(db, other, LOW, MID);
    expect(await rows(db)).toHaveLength(1);
  });
});
