import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { items } from "./db/schema";
import { createTestDb, createTestUser, imageFile } from "./db/test-helpers";
import { addMember, createGroup } from "./groups";
import { groupPosition, loadGroupView } from "./group-view";

async function setup(count = 3) {
  const db = await createTestDb();
  const user = await createTestUser(db, "alice");
  const group = await createGroup(db, user, { title: "Comic", body: "Issue one" });
  const images = [];
  for (let i = 0; i < count; i++) {
    const [row] = await db
      .insert(items)
      .values({ userId: user, kind: "image", ...imageFile(), originalName: `${i}.png` })
      .returning();
    await addMember(db, user, group.id, row.id);
    images.push(row);
  }
  return { db, user, group, images };
}

describe("groupPosition", () => {
  it("defaults to the first image and clamps to the group", () => {
    expect(groupPosition(null, 5)).toBe(1);
    expect(groupPosition("abc", 5)).toBe(1);
    expect(groupPosition("0", 5)).toBe(1);
    expect(groupPosition("-3", 5)).toBe(1);
    expect(groupPosition("3", 5)).toBe(3);
    expect(groupPosition("9", 5)).toBe(5);
    expect(groupPosition("2", 0)).toBe(1);
  });
});

describe("loadGroupView", () => {
  it("shows the first member with every member id in order", async () => {
    const { db, user, group, images } = await setup();
    const view = await loadGroupView(db, user, group.id, null);
    expect(view).toMatchObject({
      kind: "group",
      group: { id: group.id, title: "Comic", description: "Issue one" },
      position: 1,
      memberIds: images.map((image) => image.id),
      item: { id: images[0].id, originalName: "0.png" },
    });
  });

  it("shows the member at the requested position", async () => {
    const { db, user, group, images } = await setup();
    const view = await loadGroupView(db, user, group.id, "3");
    expect(view?.position).toBe(3);
    expect(view?.item?.id).toBe(images[2].id);
  });

  it("returns an empty view for a group without images", async () => {
    const { db, user, group } = await setup(0);
    expect(await loadGroupView(db, user, group.id, "2")).toMatchObject({
      position: 1,
      memberIds: [],
      item: null,
    });
  });

  it("does not show another user's group", async () => {
    const { db, group } = await setup();
    const other = await createTestUser(db, "bob");
    expect(await loadGroupView(db, other, group.id, null)).toBeNull();
  });

  it("does not show a trashed group or a plain image", async () => {
    const { db, user, group, images } = await setup();
    expect(await loadGroupView(db, user, images[0].id, null)).toBeNull();
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, group.id));
    expect(await loadGroupView(db, user, group.id, null)).toBeNull();
  });
});
