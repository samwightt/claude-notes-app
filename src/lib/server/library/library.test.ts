import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { items, tags } from "../db/schema";
import { library } from ".";

async function setup() {
  const db = await createTestDb();
  const alice = await createTestUser(db, "alice");
  const bob = await createTestUser(db, "bob");
  return { db, alice: library(db, alice), bob: library(db, bob) };
}

describe("library", () => {
  it("stamps inserted items and tags with the owner", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "note", body: "hi" });
    const tag = await alice.tags.insert({ name: "memes" });
    expect(item.userId).toBe("alice");
    expect(tag.userId).toBe("alice");
  });

  it("cannot be used to insert for another user", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "note", userId: "bob" } as never);
    expect(item.userId).toBe("alice");
  });

  it("does not let one user find another user's items", async () => {
    const { alice, bob } = await setup();
    const item = await alice.items.insert({ kind: "note" });
    expect(await alice.items.find(item.id)).toMatchObject({ id: item.id });
    expect(await bob.items.find(item.id)).toBeNull();
  });

  it("returns null for ids that are not uuids", async () => {
    const { alice } = await setup();
    expect(await alice.items.find("nope")).toBeNull();
  });

  it("lists only the user's own items, newest first", async () => {
    const { alice, bob } = await setup();
    const first = await alice.items.insert({ kind: "note", body: "1" });
    const second = await alice.items.insert({ kind: "note", body: "2" });
    await bob.items.insert({ kind: "note", body: "other" });
    const rows = await alice.items.list();
    expect(rows.map((r) => r.id).sort()).toEqual([first.id, second.id].sort());
    expect(await bob.items.list()).toHaveLength(1);
  });

  it("lists only the user's own tags and lets names repeat across users", async () => {
    const { alice, bob } = await setup();
    await alice.tags.insert({ name: "b" });
    await alice.tags.insert({ name: "a" });
    await bob.tags.insert({ name: "a" });
    expect((await alice.tags.list()).map((t) => t.name)).toEqual(["a", "b"]);
    expect(await bob.tags.list()).toHaveLength(1);
  });

  it("adds the owner condition to custom queries", async () => {
    const { db, alice, bob } = await setup();
    await alice.items.insert({ kind: "note" });
    await bob.items.insert({ kind: "note" });
    expect(await db.select().from(items).where(alice.items.owned())).toHaveLength(1);
    expect(await db.select().from(tags).where(alice.tags.owned())).toHaveLength(0);
  });

  it("refuses an empty user id", async () => {
    const { db } = await setup();
    expect(() => library(db, "")).toThrow("user id");
  });
});

describe("library settings", () => {
  it("defaults to the device theme", async () => {
    const { alice } = await setup();
    expect(await alice.settings.getTheme()).toBe("device");
  });

  it("stores the theme per user and updates it in place", async () => {
    const { alice, bob } = await setup();
    await alice.settings.setTheme("dark");
    await alice.settings.setTheme("light");
    expect(await alice.settings.getTheme()).toBe("light");
    expect(await bob.settings.getTheme()).toBe("device");
  });

  it("does not let one user change another's settings", async () => {
    const { alice, bob } = await setup();
    await alice.settings.setTheme("dark");
    await bob.settings.setTheme("light");
    expect(await alice.settings.getTheme()).toBe("dark");
    expect(await bob.settings.getTheme()).toBe("light");
  });
});

describe("library image listing", () => {
  it("counts and pages only the user's own images, newest first", async () => {
    const { alice, bob } = await setup();
    await alice.items.insert({ kind: "note", body: "not an image" });
    const first = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      title: "first",
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 0)),
    });
    const second = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      title: "second",
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 1)),
    });
    const third = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      title: "third",
      createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, 2)),
    });
    await bob.items.insert({ kind: "image", ...imageFile(), title: "bob's" });

    expect(await alice.items.countImages()).toBe(3);
    expect(await bob.items.countImages()).toBe(1);

    const all = await alice.items.listImages({ limit: 10, offset: 0 });
    expect(all.map((row) => row.id)).toEqual([third.id, second.id, first.id]);

    const paged = [
      ...(await alice.items.listImages({ limit: 2, offset: 0 })),
      ...(await alice.items.listImages({ limit: 2, offset: 2 })),
    ];
    expect(paged.map((row) => row.id)).toEqual(all.map((row) => row.id));
  });
});

const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n));

describe("library image neighbours", () => {
  it("finds the adjacent images in board order, scoped to the user", async () => {
    const { alice, bob } = await setup();
    const first = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    await alice.items.insert({ kind: "note" });
    await bob.items.insert({ kind: "image", ...imageFile() });
    const second = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const third = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });

    expect(await alice.items.imageNeighbours(second.id)).toEqual({
      newerId: third.id,
      olderId: first.id,
      index: 1,
    });
    expect(await alice.items.imageNeighbours(third.id)).toMatchObject({ newerId: null, index: 0 });
    expect(await alice.items.imageNeighbours(first.id)).toMatchObject({ olderId: null, index: 2 });
  });

  it("returns nothing for another user's image", async () => {
    const { alice, bob } = await setup();
    const theirs = await bob.items.insert({ kind: "image", ...imageFile() });
    await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await alice.items.imageNeighbours(theirs.id)).toEqual({
      newerId: null,
      olderId: null,
      index: 0,
    });
  });
});

describe("library image neighbours with equal timestamps", () => {
  it("breaks ties by id, consistent with the board order", async () => {
    const { alice } = await setup();
    const same = at(5);
    for (let i = 0; i < 4; i++)
      await alice.items.insert({ kind: "image", ...imageFile(), createdAt: same });
    const board = (await alice.items.listImages({ limit: 10, offset: 0 })).map((r) => r.id);
    for (const [i, id] of board.entries()) {
      expect(await alice.items.imageNeighbours(id)).toEqual({
        newerId: board[i - 1] ?? null,
        olderId: board[i + 1] ?? null,
        index: i,
      });
    }
  });

  it("lists and finds links only for their owner", async () => {
    const { alice, bob } = await setup();
    const link = (url: string) => ({
      kind: "link" as const,
      url,
      normalizedUrl: url,
      fetchStatus: "pending" as const,
    });
    const mine = await alice.items.insert(link("https://example.com/a"));
    await alice.items.insert(link("https://example.com/b"));
    await alice.items.insert({ kind: "note" });
    await bob.items.insert(link("https://example.com/a"));
    expect(await alice.items.listLinks()).toHaveLength(2);
    expect(await alice.items.findLinksByUrl("https://example.com/a")).toMatchObject([
      { id: mine.id },
    ]);
    expect(await bob.items.listLinks()).toHaveLength(1);
    expect(await bob.items.findLinksByUrl("https://example.com/b")).toEqual([]);
  });
});

describe("library trash", () => {
  it("hides trashed images from the board, counts, neighbours and lists", async () => {
    const { alice } = await setup();
    const first = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const middle = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const last = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    expect(await alice.items.trash(middle.id)).toBe(true);

    expect(await alice.items.countImages()).toBe(2);
    expect((await alice.items.listImages({ limit: 10, offset: 0 })).map((r) => r.id)).toEqual([
      last.id,
      first.id,
    ]);
    expect((await alice.items.list()).map((r) => r.id).sort()).toEqual([first.id, last.id].sort());
    expect(await alice.items.imageNeighbours(last.id)).toMatchObject({ olderId: first.id });
    expect((await alice.items.listTrashedImages()).map((r) => r.id)).toEqual([middle.id]);
  });

  it("restores an image with its metadata intact", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      title: "keep",
      createdAt: at(1),
    });
    await alice.items.trash(item.id);
    expect(await alice.items.restore(item.id)).toBe(true);
    expect(await alice.items.listTrashedImages()).toEqual([]);
    expect(await alice.items.listImages({ limit: 10, offset: 0 })).toMatchObject([
      { id: item.id, title: "keep", deletedAt: null },
    ]);
  });

  it("only trashes live images and only restores trashed ones", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await alice.items.restore(item.id)).toBe(false);
    expect(await alice.items.trash(item.id)).toBe(true);
    expect(await alice.items.trash(item.id)).toBe(false);
    expect(await alice.items.trash("nope")).toBe(false);
    expect(await alice.items.restore("nope")).toBe(false);
  });

  it("never trashes, restores, lists or purges another user's images", async () => {
    const { alice, bob } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await bob.items.trash(item.id)).toBe(false);
    await alice.items.trash(item.id);
    expect(await bob.items.restore(item.id)).toBe(false);
    expect(await bob.items.listTrashedImages()).toEqual([]);
    expect(await bob.items.purgeTrashedBefore(new Date(Date.now() + 1000))).toEqual([]);
    expect(await alice.items.listTrashedImages()).toHaveLength(1);
  });

  it("purges only images trashed before the cutoff", async () => {
    const { alice } = await setup();
    const old = await alice.items.insert({ kind: "image", ...imageFile() });
    const recent = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.items.trash(old.id, at(1));
    await alice.items.trash(recent.id, at(100));
    const removed = await alice.items.purgeTrashedBefore(at(50));
    expect(removed.map((r) => r.id)).toEqual([old.id]);
    expect(await alice.items.find(old.id)).toBeNull();
    expect(await alice.items.find(recent.id)).not.toBeNull();
  });

  it("refuses to trash an image that belongs to a group", async () => {
    const { alice } = await setup();
    const set = await alice.items.insert({ kind: "set" });
    const member = await alice.items.insert({
      kind: "image",
      ...imageFile(),
      groupId: set.id,
      position: 0,
    });
    expect(await alice.items.trash(member.id)).toBe(false);
    expect(await alice.items.listTrashedImages()).toEqual([]);
  });
});
