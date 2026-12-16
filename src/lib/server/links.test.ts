import { eq } from "drizzle-orm";
import { describe, expect, it } from "vite-plus/test";
import { itemLinks, items } from "./db/schema";
import { createTestDb } from "./db/test-helpers";
import { addLink, getRelatedItems, LinkError, removeLink } from "./links";

async function setup() {
  const db = await createTestDb();
  const [a, b, c] = await db
    .insert(items)
    .values([
      { kind: "note", title: "A" },
      { kind: "image", title: "B" },
      { kind: "note", title: "C" },
    ])
    .returning();
  return { db: db as never as Parameters<typeof addLink>[0], raw: db, a, b, c };
}

describe("links", () => {
  it("shows each side as related to the other", async () => {
    const { db, a, b } = await setup();
    await addLink(db, a.id, b.id);
    expect(await getRelatedItems(db, a.id)).toMatchObject([
      { id: b.id, kind: "image", title: "B" },
    ]);
    expect(await getRelatedItems(db, b.id)).toMatchObject([
      { id: a.id, kind: "note", title: "A" },
    ]);
  });

  it("creates one row however often or in whichever order it links", async () => {
    const { db, raw, a, b } = await setup();
    await addLink(db, a.id, b.id);
    await addLink(db, a.id, b.id);
    await addLink(db, b.id, a.id);
    expect(await raw.select().from(itemLinks)).toHaveLength(1);
  });

  it("rejects linking an item to itself", async () => {
    const { db, a } = await setup();
    await expect(addLink(db, a.id, a.id)).rejects.toBeInstanceOf(LinkError);
    await expect(removeLink(db, a.id, a.id)).rejects.toBeInstanceOf(LinkError);
  });

  it("rejects unordered rows at the database level", async () => {
    const { raw, a, b } = await setup();
    const [lo, hi] = a.id < b.id ? [a.id, b.id] : [b.id, a.id];
    await expect(raw.insert(itemLinks).values({ itemA: hi, itemB: lo })).rejects.toBeDefined();
  });

  it("rejects links to items that do not exist", async () => {
    const { db, a } = await setup();
    await expect(addLink(db, a.id, crypto.randomUUID())).rejects.toBeDefined();
  });

  it("removes a link from both sides in either order", async () => {
    const { db, a, b } = await setup();
    await addLink(db, a.id, b.id);
    await removeLink(db, b.id, a.id);
    expect(await getRelatedItems(db, a.id)).toEqual([]);
    expect(await getRelatedItems(db, b.id)).toEqual([]);
  });

  it("lists the newest link first", async () => {
    const { db, raw, a, b, c } = await setup();
    await addLink(db, a.id, b.id);
    await addLink(db, a.id, c.id);
    await raw
      .update(itemLinks)
      .set({ createdAt: new Date("2020-01-01") })
      .where(eq(itemLinks.itemB, b.id < a.id ? a.id : b.id));
    const related = await getRelatedItems(db, a.id);
    expect(related).toHaveLength(2);
    expect(related[0].createdAt.getTime()).toBeGreaterThanOrEqual(related[1].createdAt.getTime());
  });

  it("removes links when an item is deleted and leaves the others", async () => {
    const { db, raw, a, b, c } = await setup();
    await addLink(db, a.id, b.id);
    await addLink(db, b.id, c.id);
    await raw.delete(items).where(eq(items.id, a.id));
    expect(await raw.select().from(itemLinks)).toHaveLength(1);
    expect(await getRelatedItems(db, b.id)).toMatchObject([{ id: c.id }]);
    expect(await raw.select().from(items)).toHaveLength(2);
  });
});
