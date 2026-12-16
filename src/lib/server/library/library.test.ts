import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser, imageFile } from "../db/test-helpers";
import { itemTags, items, tagAliases, tagParents, tags } from "../db/schema";
import { eq, sql } from "drizzle-orm";
import { isLibraryKind, library } from ".";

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

describe("library importedSources", () => {
  it("lists only the caller's imported sources", async () => {
    const { alice, bob } = await setup();
    await alice.items.insert({ kind: "note", body: "a", importSource: "mymind:card:1" });
    await alice.items.insert({ kind: "note", body: "plain" });
    await bob.items.insert({ kind: "note", body: "b", importSource: "mymind:card:2" });
    expect([...(await alice.items.importedSources())]).toEqual(["mymind:card:1"]);
    expect([...(await bob.items.importedSources())]).toEqual(["mymind:card:2"]);
  });

  it("lets two users import the same source but not one user twice", async () => {
    const { alice, bob } = await setup();
    await alice.items.insert({ kind: "note", body: "a", importSource: "s" });
    await bob.items.insert({ kind: "note", body: "b", importSource: "s" });
    await expect(
      alice.items.insert({ kind: "note", body: "again", importSource: "s" }),
    ).rejects.toThrow(/items_user_import_source_unique|duplicate|Failed query/);
  });
});

describe("library findLive", () => {
  it("returns only the owner's live items among the ids and ignores invalid ids", async () => {
    const { alice, bob } = await setup();
    const mine = await alice.items.insert({ kind: "note", body: "a" });
    const trashed = await alice.items.insert({ kind: "note", body: "b" });
    await alice.items.trash(trashed.id);
    const theirs = await bob.items.insert({ kind: "note", body: "c" });
    const found = await alice.items.findLive([mine.id, trashed.id, theirs.id, "not-a-uuid"]);
    expect(found.map((row) => row.id)).toEqual([mine.id]);
    expect(await alice.items.findLive([])).toEqual([]);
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

  it("defaults to comfortable density and stores it per user without touching the theme", async () => {
    const { alice, bob } = await setup();
    expect(await alice.settings.getDensity()).toBe("comfortable");
    await alice.settings.setTheme("dark");
    await alice.settings.setDensity("large");
    await alice.settings.setDensity("compact");
    expect(await alice.settings.getDensity()).toBe("compact");
    expect(await alice.settings.getTheme()).toBe("dark");
    expect(await bob.settings.getDensity()).toBe("comfortable");
  });

  it("does not let one user change another's settings", async () => {
    const { alice, bob } = await setup();
    await alice.settings.setTheme("dark");
    await bob.settings.setTheme("light");
    expect(await alice.settings.getTheme()).toBe("dark");
    expect(await bob.settings.getTheme()).toBe("light");
  });
});

describe("library board view setting", () => {
  it("defaults to grid and stores the view per user without touching the theme", async () => {
    const { alice, bob } = await setup();
    expect(await alice.settings.getBoardView()).toBe("grid");
    await alice.settings.setTheme("dark");
    await alice.settings.setBoardView("table");
    await bob.settings.setBoardView("grid");
    expect(await alice.settings.getBoardView()).toBe("table");
    expect(await alice.settings.getTheme()).toBe("dark");
    expect(await bob.settings.getBoardView()).toBe("grid");
    await alice.settings.setBoardView("grid");
    expect(await alice.settings.getBoardView()).toBe("grid");
  });

  it("keeps the board view when the theme changes", async () => {
    const { alice } = await setup();
    await alice.settings.setBoardView("table");
    await alice.settings.setTheme("light");
    expect(await alice.settings.getBoardView()).toBe("table");
  });
});

describe("library image listing", () => {
  it("counts and pages only the user's own images, newest first", async () => {
    const { alice, bob } = await setup();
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

    expect(await alice.items.countBoard()).toMatchObject({ total: 3 });
    expect(await bob.items.countBoard()).toMatchObject({ total: 1 });

    const all = await alice.items.listBoard({ limit: 10, offset: 0 });
    expect(all.map((row) => row.id)).toEqual([third.id, second.id, first.id]);

    const paged = [
      ...(await alice.items.listBoard({ limit: 2, offset: 0 })),
      ...(await alice.items.listBoard({ limit: 2, offset: 2 })),
    ];
    expect(paged.map((row) => row.id)).toEqual(all.map((row) => row.id));
  });
});

const at = (n: number) => new Date(Date.UTC(2026, 0, 1, 0, 0, n));

describe("library board with notes", () => {
  it("interleaves notes and images by creation date and counts each kind", async () => {
    const { alice, bob } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const note = await alice.items.insert({ kind: "note", body: "hello", createdAt: at(2) });
    const newest = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    await bob.items.insert({ kind: "note", body: "bob's note", createdAt: at(4) });

    expect(await alice.items.countBoard()).toEqual({
      images: 2,
      notes: 1,
      links: 0,
      groups: 0,
      total: 3,
    });
    expect((await alice.items.listBoard({ limit: 10, offset: 0 })).map((r) => r.id)).toEqual([
      newest.id,
      note.id,
      image.id,
    ]);
  });

  it("counts notes ahead of an image in its board index", async () => {
    const { alice } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const note = await alice.items.insert({ kind: "note", body: "newer", createdAt: at(2) });
    expect(await alice.items.neighbours(image.id)).toMatchObject({ newerId: note.id, index: 1 });
  });

  it("steps in upload order whatever order or filter the board uses", async () => {
    const { alice } = await setup();
    const first = await alice.items.insert({ kind: "note", body: "a", createdAt: at(1) });
    const second = await alice.items.insert({ kind: "note", body: "b", createdAt: at(2) });
    const third = await alice.items.insert({ kind: "note", body: "c", createdAt: at(3) });
    const oldestFirst = {
      field: "uploaded" as const,
      sort: "oldest" as const,
      from: at(2),
      to: null,
    };
    const board = await alice.items.listBoard({ limit: 10, offset: 0, filter: oldestFirst });
    expect(board.map((row) => row.id)).toEqual([second.id, third.id]);
    expect(await alice.items.countBoard(oldestFirst)).toMatchObject({ total: 2 });
    expect(await alice.items.neighbours(second.id)).toEqual({
      newerId: third.id,
      olderId: first.id,
      index: 1,
      total: 3,
    });
  });

  it("steps between every board kind and ignores trashed items and other users", async () => {
    const { alice, bob } = await setup();
    const link = (createdAt: Date) => ({
      kind: "link" as const,
      url: "https://example.com/",
      normalizedUrl: "https://example.com/",
      fetchStatus: "ready" as const,
      createdAt,
    });
    const oldest = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const middle = await alice.items.insert(link(at(2)));
    const trashed = await alice.items.insert({ kind: "note", body: "gone", createdAt: at(3) });
    await alice.items.trash(trashed.id);
    const newest = await alice.items.insert({ kind: "note", body: "n", createdAt: at(4) });
    await bob.items.insert(link(at(5)));
    expect(await alice.items.neighbours(middle.id)).toEqual({
      newerId: newest.id,
      olderId: oldest.id,
      index: 1,
      total: 3,
    });
  });

  it("steps through images and notes in board order", async () => {
    const { alice } = await setup();
    const older = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const between = await alice.items.insert({ kind: "note", body: "between", createdAt: at(2) });
    const newer = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    expect(await alice.items.neighbours(older.id)).toMatchObject({ newerId: between.id });
    expect(await alice.items.neighbours(between.id)).toEqual({
      newerId: newer.id,
      olderId: older.id,
      index: 1,
      total: 3,
    });
  });

  it("skips trashed items and other users' notes when stepping", async () => {
    const { alice, bob } = await setup();
    const first = await alice.items.insert({ kind: "note", body: "first", createdAt: at(1) });
    const gone = await alice.items.insert({ kind: "note", body: "gone", createdAt: at(2) });
    await bob.items.insert({ kind: "note", body: "bob", createdAt: at(3) });
    const last = await alice.items.insert({ kind: "note", body: "last", createdAt: at(4) });
    await alice.items.trash(gone.id);
    expect(await alice.items.neighbours(first.id)).toMatchObject({ newerId: last.id });
    expect(await alice.items.neighbours(last.id)).toMatchObject({ olderId: first.id });
  });

  it("refuses to trash or restore kinds that cannot be trashed, for anyone", async () => {
    const { db, alice, bob } = await setup();
    const set = await alice.items.insert({ kind: "set" });
    expect(await alice.items.trash(set.id)).toBe(false);
    expect(await bob.items.trash(set.id)).toBe(false);
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, set.id));
    expect(await alice.items.restore(set.id)).toBe(false);
    expect(await bob.items.restore(set.id)).toBe(false);
    expect(await alice.items.listTrashed()).toEqual([]);
    expect(await alice.items.purgeTrashedBefore(new Date(Date.now() + 1000))).toEqual([]);
    expect(isLibraryKind("link")).toBe(true);
    expect(isLibraryKind("set")).toBe(false);
  });

  it("trashes and restores a note like an image", async () => {
    const { alice, bob } = await setup();
    const note = await alice.items.insert({ kind: "note", body: "bye" });
    expect(await bob.items.trash(note.id)).toBe(false);
    expect(await alice.items.trash(note.id)).toBe(true);
    expect(await alice.items.countBoard()).toMatchObject({ total: 0 });
    expect((await alice.items.listTrashed()).map((r) => r.id)).toEqual([note.id]);
    expect(await bob.items.listTrashed()).toEqual([]);
    expect(await alice.items.restore(note.id)).toBe(true);
    expect(await alice.items.countBoard()).toMatchObject({ notes: 1, total: 1 });
  });
});

describe("library board with groups", () => {
  async function groupWithMembers(lib: Awaited<ReturnType<typeof setup>>["alice"], n: number) {
    const set = await lib.items.insert({ kind: "set", title: "Trip" });
    const members = [];
    for (let i = 0; i < n; i++) {
      members.push(
        await lib.items.insert({ kind: "image", ...imageFile(), groupId: set.id, position: i }),
      );
    }
    return { set, members };
  }

  it("shows one cell per group, hides its members and counts cells", async () => {
    const { alice } = await setup();
    const loose = await alice.items.insert({ kind: "image", ...imageFile() });
    const { set, members } = await groupWithMembers(alice, 3);
    const rows = await alice.items.listBoard({ limit: 60, offset: 0 });
    expect(rows.map((r) => r.id).sort()).toEqual([loose.id, set.id].sort());
    expect(rows.some((r) => members.some((m) => m.id === r.id))).toBe(false);
    expect(await alice.items.countBoard()).toMatchObject({ images: 1, groups: 1, total: 2 });
  });

  it("summarises a group with its live member count and first member as cover", async () => {
    const { alice } = await setup();
    const { set, members } = await groupWithMembers(alice, 3);
    const summaries = await alice.items.groupSummaries([set.id, "not-a-uuid"]);
    expect(summaries.get(set.id)).toEqual({ count: 3, coverId: members[0].id, coverFailed: false });
  });

  it("hides a group whose members are all in the trash", async () => {
    const { db, alice } = await setup();
    const { set, members } = await groupWithMembers(alice, 1);
    expect((await alice.items.listBoard({ limit: 60, offset: 0 })).map((r) => r.id)).toEqual([
      set.id,
    ]);
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, members[0].id));
    expect(await alice.items.listBoard({ limit: 60, offset: 0 })).toEqual([]);
    expect(await alice.items.countBoard()).toMatchObject({ groups: 0, total: 0 });
  });

  it("shows individual members instead of group cells when filtering by tag", async () => {
    const { alice } = await setup();
    const { set, members } = await groupWithMembers(alice, 2);
    await alice.tags.addToItem(members[0].id, "beach");
    const rows = await alice.items.listBoard({ limit: 60, offset: 0, tag: "beach" });
    expect(rows.map((r) => r.id)).toEqual([members[0].id]);
    expect(rows.some((r) => r.id === set.id)).toBe(false);
    expect(await alice.items.countBoard(undefined, "beach")).toMatchObject({
      images: 1,
      groups: 0,
    });
  });

  it("picks the first live image member as the cover", async () => {
    const { db, alice } = await setup();
    const { set, members } = await groupWithMembers(alice, 3);
    await db.update(items).set({ deletedAt: new Date() }).where(eq(items.id, members[0].id));
    const summary = (await alice.items.groupSummaries([set.id])).get(set.id);
    expect(summary).toMatchObject({ count: 2, coverId: members[1].id });
  });

  it("does not summarise or count another user's group", async () => {
    const { alice, bob } = await setup();
    const { set } = await groupWithMembers(alice, 2);
    expect((await bob.items.groupSummaries([set.id])).size).toBe(0);
    expect((await bob.items.listBoard({ limit: 60, offset: 0 })).length).toBe(0);
    expect(await bob.items.countBoard()).toMatchObject({ groups: 0, total: 0 });
  });
});

describe("library board with links", () => {
  const link = (n: number, extra: object = {}) => ({
    kind: "link" as const,
    url: `https://example.com/${n}`,
    normalizedUrl: `https://example.com/${n}`,
    fetchStatus: "pending" as const,
    createdAt: at(n),
    ...extra,
  });

  it("interleaves links with images and notes and counts them", async () => {
    const { alice, bob } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const saved = await alice.items.insert(link(2));
    const note = await alice.items.insert({ kind: "note", body: "n", createdAt: at(3) });
    await bob.items.insert(link(4));

    expect(await alice.items.countBoard()).toEqual({
      images: 1,
      notes: 1,
      links: 1,
      groups: 0,
      total: 3,
    });
    expect((await alice.items.listBoard({ limit: 10, offset: 0 })).map((r) => r.id)).toEqual([
      note.id,
      saved.id,
      image.id,
    ]);
    expect(await bob.items.countBoard()).toMatchObject({ links: 1, total: 1 });
  });

  it("leaves trashed links off the board", async () => {
    const { alice } = await setup();
    const saved = await alice.items.insert(link(1));
    expect(await alice.items.trash(saved.id)).toBe(true);
    expect(await alice.items.countBoard()).toMatchObject({ links: 0, total: 0 });
  });

  it("steps through links between images and notes", async () => {
    const { alice } = await setup();
    const older = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const between = await alice.items.insert(link(2));
    const newer = await alice.items.insert({ kind: "note", body: "n", createdAt: at(3) });
    expect(await alice.items.neighbours(older.id)).toMatchObject({ newerId: between.id, index: 2 });
    expect(await alice.items.neighbours(newer.id)).toMatchObject({ olderId: between.id });
  });

  it("counts links ahead of an image in its board index", async () => {
    const { alice } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const saved = await alice.items.insert(link(2));
    expect(await alice.items.neighbours(image.id)).toMatchObject({ newerId: saved.id, index: 1 });
  });
});

describe("library image neighbours", () => {
  it("finds the adjacent images in board order, scoped to the user", async () => {
    const { alice, bob } = await setup();
    const first = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    await bob.items.insert({ kind: "image", ...imageFile() });
    const second = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const third = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });

    expect(await alice.items.neighbours(second.id)).toEqual({
      newerId: third.id,
      olderId: first.id,
      index: 1,
      total: 3,
    });
    expect(await alice.items.neighbours(third.id)).toMatchObject({ newerId: null, index: 0 });
    expect(await alice.items.neighbours(first.id)).toMatchObject({ olderId: null, index: 2 });
  });

  it("returns nothing for another user's image", async () => {
    const { alice, bob } = await setup();
    const theirs = await bob.items.insert({ kind: "image", ...imageFile() });
    await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await alice.items.neighbours(theirs.id)).toEqual({
      newerId: null,
      olderId: null,
      index: 0,
      total: 1,
    });
  });
});

describe("library shortcut overrides", () => {
  it("stores, replaces and resets overrides per user", async () => {
    const { alice, bob } = await setup();
    await alice.shortcuts.set("detail.newer", ["n"]);
    await alice.shortcuts.set("detail.newer", ["m", "ArrowUp"]);
    await alice.shortcuts.set("grid.open", ["o"]);
    await bob.shortcuts.set("detail.newer", ["b"]);

    expect(await alice.shortcuts.list()).toEqual({
      "detail.newer": ["m", "ArrowUp"],
      "grid.open": ["o"],
    });
    expect(await bob.shortcuts.list()).toEqual({ "detail.newer": ["b"] });

    await alice.shortcuts.reset("detail.newer");
    expect(await alice.shortcuts.list()).toEqual({ "grid.open": ["o"] });
    expect(await bob.shortcuts.list()).toEqual({ "detail.newer": ["b"] });
  });

  it("resets only the user's own overrides", async () => {
    const { alice, bob } = await setup();
    await alice.shortcuts.set("a.b", ["x"]);
    await bob.shortcuts.set("a.b", ["y"]);
    await alice.shortcuts.resetAll();
    expect(await alice.shortcuts.list()).toEqual({});
    expect(await bob.shortcuts.list()).toEqual({ "a.b": ["y"] });
    await alice.shortcuts.reset("a.b");
    expect(await bob.shortcuts.list()).toEqual({ "a.b": ["y"] });
  });
});

describe("library image strip", () => {
  it("lists images newest first around the current one, past notes, within the radius", async () => {
    const { alice, bob } = await setup();
    const images = [];
    for (let i = 0; i < 7; i++) {
      images.push(
        await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(i * 2) }),
      );
    }
    await alice.items.insert({ kind: "note", createdAt: at(5) });
    await bob.items.insert({ kind: "image", ...imageFile(), createdAt: at(5) });
    const newestFirst = images.map((row) => row.id).reverse();

    expect(await alice.items.imageStrip(images[3].id, 2)).toEqual(newestFirst.slice(1, 6));
    expect(await alice.items.imageStrip(images[6].id, 2)).toEqual(newestFirst.slice(0, 3));
    expect(await alice.items.imageStrip(images[0].id, 2)).toEqual(newestFirst.slice(4));
  });

  it("skips trashed images and is empty for another user's or a trashed image", async () => {
    const { alice, bob } = await setup();
    const older = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const trashed = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const newer = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    await alice.items.trash(trashed.id);
    const theirs = await bob.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });

    expect(await alice.items.imageStrip(newer.id)).toEqual([newer.id, older.id]);
    expect(await alice.items.imageStrip(trashed.id)).toEqual([]);
    expect(await alice.items.imageStrip(theirs.id)).toEqual([]);
    expect(await bob.items.imageStrip(newer.id)).toEqual([]);
  });
});

describe("library image neighbours with equal timestamps", () => {
  it("breaks ties by id, consistent with the board order", async () => {
    const { alice } = await setup();
    const same = at(5);
    for (let i = 0; i < 4; i++)
      await alice.items.insert({ kind: "image", ...imageFile(), createdAt: same });
    const board = (await alice.items.listBoard({ limit: 10, offset: 0 })).map((r) => r.id);
    for (const [i, id] of board.entries()) {
      expect(await alice.items.neighbours(id)).toEqual({
        newerId: board[i - 1] ?? null,
        olderId: board[i + 1] ?? null,
        index: i,
        total: 4,
      });
    }
  });

  it("lists and finds links only for their owner and hides trashed ones", async () => {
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
    const links = async (who: typeof alice) =>
      (await who.items.listBoard({ limit: 10, offset: 0 })).filter((r) => r.kind === "link");
    expect(await links(alice)).toHaveLength(2);
    expect(await alice.items.findLinksByUrl("https://example.com/a")).toMatchObject([
      { id: mine.id },
    ]);
    expect(await links(bob)).toHaveLength(1);
    await alice.items.trash(mine.id);
    expect(await links(alice)).toHaveLength(1);
    expect(await bob.items.findLinksByUrl("https://example.com/b")).toEqual([]);
  });
});

describe("library image text edits", () => {
  it("makes edited text searchable until the image is trashed", async () => {
    const { alice } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.items.updateImageText(image.id, { title: "Lighthouse", body: "Stormy harbour" });
    const found = async (q: string) =>
      (await alice.items.search(q, { limit: 10, offset: 0 })).items.map((i) => i.id);
    expect(await found("lighthouse")).toEqual([image.id]);
    expect(await found("harbour")).toEqual([image.id]);
    await alice.items.trash(image.id);
    expect(await found("lighthouse")).toEqual([]);
  });

  it("stores the title and description of an owned live image", async () => {
    const { alice, bob } = await setup();
    const image = await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await alice.items.updateImageText(image.id, { title: "T", body: "D" })).toBe(true);
    expect(await alice.items.find(image.id)).toMatchObject({ title: "T", body: "D" });
    expect(await alice.items.updateImageText(image.id, { title: null, body: null })).toBe(true);
    expect(await alice.items.find(image.id)).toMatchObject({ title: null, body: null });
    expect(await bob.items.updateImageText(image.id, { title: "X", body: "Y" })).toBe(false);
    expect(await alice.items.find(image.id)).toMatchObject({ title: null });
  });

  it("refuses notes, trashed images and malformed ids", async () => {
    const { alice } = await setup();
    const note = await alice.items.insert({ kind: "note", body: "n" });
    const image = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.items.trash(image.id);
    expect(await alice.items.updateImageText(note.id, { title: "x", body: null })).toBe(false);
    expect(await alice.items.updateImageText(image.id, { title: "x", body: null })).toBe(false);
    expect(await alice.items.updateImageText("nope", { title: "x", body: null })).toBe(false);
  });
});

describe("library note edits", () => {
  it("updates only the owner's live notes", async () => {
    const { db, alice, bob } = await setup();
    const note = await alice.items.insert({ kind: "note", body: "old" });
    const [image] = await db
      .insert(items)
      .values({ userId: "alice", kind: "image", ...imageFile() })
      .returning();
    expect(await bob.items.updateNoteBody(note.id, "hijack")).toBe(false);
    expect(await alice.items.updateNoteBody(image.id, "nope")).toBe(false);
    expect(await alice.items.updateNoteBody("not-a-uuid", "nope")).toBe(false);
    expect(await alice.items.updateNoteBody(note.id, "new")).toBe(true);
    expect((await alice.items.find(note.id))?.body).toBe("new");
    expect((await alice.items.find(image.id))?.body).toBeNull();
    await alice.items.trash(note.id);
    expect(await alice.items.updateNoteBody(note.id, "late")).toBe(false);
    expect((await alice.items.find(note.id))?.body).toBe("new");
  });
});

describe("library trash", () => {
  it("hides trashed images from the board, counts, neighbours and lists", async () => {
    const { alice } = await setup();
    const first = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const middle = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const last = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    expect(await alice.items.trash(middle.id)).toBe(true);

    expect(await alice.items.countBoard()).toMatchObject({ total: 2 });
    expect((await alice.items.listBoard({ limit: 10, offset: 0 })).map((r) => r.id)).toEqual([
      last.id,
      first.id,
    ]);
    expect((await alice.items.list()).map((r) => r.id).sort()).toEqual([first.id, last.id].sort());
    expect(await alice.items.neighbours(last.id)).toMatchObject({ olderId: first.id });
    expect((await alice.items.listTrashed()).map((r) => r.id)).toEqual([middle.id]);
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
    expect(await alice.items.listTrashed()).toEqual([]);
    expect(await alice.items.listBoard({ limit: 10, offset: 0 })).toMatchObject([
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
    expect(await bob.items.listTrashed()).toEqual([]);
    expect(await bob.items.purgeTrashedBefore(new Date(Date.now() + 1000))).toEqual([]);
    expect(await alice.items.listTrashed()).toHaveLength(1);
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
    expect(await alice.items.listTrashed()).toEqual([]);
  });
});

describe("library item events", () => {
  it("records tag additions once, with the tag name, by the user", async () => {
    const { alice, bob } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(item.id, "  Memes ");
    await alice.tags.addToItem(item.id, "memes");
    expect((await alice.events.list(item.id)).map((e) => [e.kind, e.source, e.message])).toEqual([
      ["tag_added", "user", "Memes"],
    ]);
    expect(await bob.tags.addToItem(item.id, "memes")).toBeNull();
    expect(await bob.events.list(item.id)).toEqual([]);
  });

  it("records events for an owned item and lists them oldest first", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    const first = new Date("2026-01-01T00:00:00Z");
    const second = new Date("2026-01-01T00:01:00Z");
    expect(
      await alice.events.record(
        item.id,
        { kind: "thumbnail_failed", source: "t", message: "bad" },
        second,
      ),
    ).toBe(true);
    expect(await alice.events.record(item.id, { kind: "uploaded", source: "user" }, first)).toBe(
      true,
    );
    const events = await alice.events.list(item.id);
    expect(events.map((e) => [e.kind, e.source, e.message, e.userId])).toEqual([
      ["uploaded", "user", null, "alice"],
      ["thumbnail_failed", "t", "bad", "alice"],
    ]);
  });

  it("does not record or reveal events across users", async () => {
    const { alice, bob } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.events.record(item.id, { kind: "uploaded", source: "user" });
    expect(await bob.events.record(item.id, { kind: "ocr_done", source: "ocr" })).toBe(false);
    expect(await bob.events.list(item.id)).toEqual([]);
    expect(await alice.events.list(item.id)).toHaveLength(1);
  });

  it("ignores unknown and malformed ids", async () => {
    const { alice } = await setup();
    expect(await alice.events.record("nope", { kind: "uploaded", source: "user" })).toBe(false);
    expect(
      await alice.events.record("00000000-0000-4000-8000-000000000000", {
        kind: "uploaded",
        source: "user",
      }),
    ).toBe(false);
    expect(await alice.events.list("nope")).toEqual([]);
  });

  it("deletes events with their item", async () => {
    const { db, alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.events.record(item.id, { kind: "uploaded", source: "user" });
    await db.delete(items).where(eq(items.id, item.id));
    expect(await alice.events.list(item.id)).toEqual([]);
  });
});

describe("library usage", () => {
  async function setup() {
    const db = await createTestDb();
    const a = await createTestUser(db, "usage-a");
    const b = await createTestUser(db, "usage-b");
    return { db, a, b };
  }

  const image = (userId: string, values: Partial<typeof items.$inferInsert> = {}) => ({
    userId,
    kind: "image" as const,
    storageKey: `images/${crypto.randomUUID()}`,
    mimeType: "image/png",
    ...values,
  });

  it("sums originals, display copies and thumbnails with counts", async () => {
    const { db, a } = await setup();
    await db
      .insert(items)
      .values([
        image(a, { sizeBytes: 1000, thumbnailSizeBytes: 100 }),
        image(a, { sizeBytes: 3000, displaySizeBytes: 700, thumbnailSizeBytes: 150 }),
      ]);
    expect(await library(db, a).usage()).toEqual({
      originals: { count: 2, bytes: 4000 },
      displays: { count: 1, bytes: 700 },
      thumbnails: { count: 2, bytes: 250 },
      totalBytes: 4950,
    });
  });

  it("is all zeros for an empty library and ignores notes", async () => {
    const { db, a } = await setup();
    await db.insert(items).values({ userId: a, kind: "note", body: "hi", sizeBytes: 99 });
    expect(await library(db, a).usage()).toEqual({
      originals: { count: 0, bytes: 0 },
      displays: { count: 0, bytes: 0 },
      thumbnails: { count: 0, bytes: 0 },
      totalBytes: 0,
    });
  });

  it("still counts trashed images, whose files remain in storage", async () => {
    const { db, a } = await setup();
    await db
      .insert(items)
      .values(image(a, { sizeBytes: 40, thumbnailSizeBytes: 2, deletedAt: new Date() }));
    expect((await library(db, a).usage()).totalBytes).toBe(42);
  });

  it("never counts another user's files", async () => {
    const { db, a, b } = await setup();
    await db
      .insert(items)
      .values([
        image(a, { sizeBytes: 10, thumbnailSizeBytes: 1 }),
        image(b, { sizeBytes: 5000, displaySizeBytes: 900, thumbnailSizeBytes: 400 }),
      ]);
    expect((await library(db, a).usage()).totalBytes).toBe(11);
    expect((await library(db, b).usage()).totalBytes).toBe(6300);
  });
});

describe("library item tags", () => {
  it("adds a tag once, matching names case-insensitively and trimmed", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    const first = await alice.tags.addToItem(item.id, "  Memes ");
    const second = await alice.tags.addToItem(item.id, "memes");
    expect(second?.id).toBe(first?.id);
    expect(await alice.tags.forItem(item.id)).toEqual([{ id: first!.id, name: "Memes" }]);
    expect(await alice.tags.list()).toHaveLength(1);
  });

  it("reuses an existing tag for another image", async () => {
    const { alice } = await setup();
    const a = await alice.items.insert({ kind: "image", ...imageFile() });
    const b = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(a.id, "cats");
    await alice.tags.addToItem(b.id, "CATS");
    expect(await alice.tags.list()).toHaveLength(1);
    expect(await alice.tags.forItem(b.id)).toHaveLength(1);
  });

  it("ignores blank names", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    expect(await alice.tags.addToItem(item.id, "   ")).toBeNull();
    expect(await alice.tags.list()).toHaveLength(0);
  });

  it("removes a tag from an image without deleting the tag", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    const tag = await alice.tags.addToItem(item.id, "x");
    expect(await alice.tags.removeFromItem(item.id, tag!.id)).toBe(true);
    expect(await alice.tags.forItem(item.id)).toEqual([]);
    expect(await alice.tags.list()).toHaveLength(1);
    expect(await alice.tags.removeFromItem(item.id, tag!.id)).toBe(false);
  });

  it("lists tags in name order", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(item.id, "b");
    await alice.tags.addToItem(item.id, "a");
    expect((await alice.tags.forItem(item.id)).map((t) => t.name)).toEqual(["a", "b"]);
  });

  it("cannot read or change another user's item tags", async () => {
    const { alice, bob } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    const tag = await alice.tags.addToItem(item.id, "private");
    expect(await bob.tags.addToItem(item.id, "intruder")).toBeNull();
    expect(await bob.tags.forItem(item.id)).toEqual([]);
    expect(await bob.tags.removeFromItem(item.id, tag!.id)).toBe(false);
    expect(await bob.tags.list()).toHaveLength(0);
    expect(await alice.tags.forItem(item.id)).toHaveLength(1);
  });

  it("cannot remove another user's tag by id from its own item", async () => {
    const { alice, bob } = await setup();
    const aliceItem = await alice.items.insert({ kind: "image", ...imageFile() });
    const bobItem = await bob.items.insert({ kind: "image", ...imageFile() });
    const bobTag = await bob.tags.addToItem(bobItem.id, "mine");
    expect(await alice.tags.removeFromItem(aliceItem.id, bobTag!.id)).toBe(false);
    expect(await bob.tags.forItem(bobItem.id)).toHaveLength(1);
  });

  it("bumps the image's updatedAt only when a tag really changes", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    const stamp = async () => (await alice.items.find(item.id))!.updatedAt.getTime();
    const start = await stamp();
    await new Promise((r) => setTimeout(r, 5));
    const tag = await alice.tags.addToItem(item.id, "x");
    const added = await stamp();
    expect(added).toBeGreaterThan(start);
    await new Promise((r) => setTimeout(r, 5));
    await alice.tags.addToItem(item.id, "X");
    expect(await stamp()).toBe(added);
    await alice.tags.removeFromItem(item.id, tag!.id);
    expect(await stamp()).toBeGreaterThan(added);
  });

  it("does not tag a trashed image", async () => {
    const { alice } = await setup();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.items.trash(item.id);
    expect(await alice.tags.addToItem(item.id, "late")).toBeNull();
    expect(await alice.tags.list()).toHaveLength(0);
  });

  it("returns nothing for ids that are not uuids", async () => {
    const { alice } = await setup();
    expect(await alice.tags.forItem("nope")).toEqual([]);
    expect(await alice.tags.addToItem("nope", "x")).toBeNull();
    expect(await alice.tags.removeFromItem("nope", "nope")).toBe(false);
  });
});

describe("library tag filter", () => {
  async function tagged() {
    const { alice, bob } = await setup();
    const a = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(1) });
    const b = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(2) });
    const note = await alice.items.insert({ kind: "note", body: "n", createdAt: at(3) });
    await alice.tags.addToItem(a.id, "Cats");
    await alice.tags.addToItem(note.id, "cats");
    await alice.tags.addToItem(b.id, "dogs");
    return { alice, bob, a, b, note };
  }

  it("narrows the board and its counts to the tag, case-insensitively", async () => {
    const { alice, a, note } = await tagged();
    const counts = await alice.items.countBoard(undefined, "CATS");
    expect(counts).toMatchObject({ images: 1, notes: 1, total: 2 });
    const rows = await alice.items.listBoard({ limit: 10, offset: 0, tag: "cats" });
    expect(rows.map((r) => r.id)).toEqual([note.id, a.id]);
  });

  it("pages within the filtered results", async () => {
    const { alice, a, note } = await tagged();
    const first = await alice.items.listBoard({ limit: 1, offset: 0, tag: "cats" });
    const second = await alice.items.listBoard({ limit: 1, offset: 1, tag: "cats" });
    expect([first[0].id, second[0].id]).toEqual([note.id, a.id]);
  });

  it("excludes trashed items from results and counts", async () => {
    const { alice, a } = await tagged();
    await alice.items.trash(a.id);
    expect(await alice.items.countBoard(undefined, "cats")).toMatchObject({ total: 1 });
    expect(await alice.items.listBoard({ limit: 10, offset: 0, tag: "cats" })).toHaveLength(1);
  });

  it("finds nothing for an unknown tag and never matches another user's tag", async () => {
    const { alice, bob } = await tagged();
    expect(await alice.items.countBoard(undefined, "nope")).toMatchObject({ total: 0 });
    expect(await bob.items.countBoard(undefined, "cats")).toMatchObject({ total: 0 });
    expect(await bob.items.listBoard({ limit: 10, offset: 0, tag: "cats" })).toEqual([]);
  });

  it("lists tags with counts of live board items, alphabetically", async () => {
    const { alice, bob, a } = await tagged();
    await alice.tags.insert({ name: "empty" });
    const names = (list: { name: string; count: number }[]) =>
      list.map((t) => `${t.name}:${t.count}`);
    expect(names(await alice.tags.listWithCounts())).toEqual(["Cats:2", "dogs:1", "empty:0"]);
    await alice.items.trash(a.id);
    expect(names(await alice.tags.listWithCounts())).toEqual(["Cats:1", "dogs:1", "empty:0"]);
    expect(await bob.tags.listWithCounts()).toEqual([]);
  });
});

describe("library search", () => {
  const page = { limit: 20, offset: 0 };

  async function seeded() {
    const { db, alice, bob } = await setup();
    const kitchen = await alice.items.insert({
      kind: "note",
      title: "Kitchen plans",
      body: "Replace the cabinets and repaint the walls",
      createdAt: at(1),
    });
    const garden = await alice.items.insert({
      kind: "note",
      body: "Tomatoes need staking before July",
      createdAt: at(2),
    });
    return { db, alice, bob, kitchen, garden };
  }

  const ids = async (library: Awaited<ReturnType<typeof setup>>["alice"], query: string) =>
    (await library.items.search(query, page)).items.map((item) => item.id);

  it("finds a word in a note's body or title", async () => {
    const { alice, kitchen, garden } = await seeded();
    expect(await ids(alice, "cabinets")).toEqual([kitchen.id]);
    expect(await ids(alice, "kitchen")).toEqual([kitchen.id]);
    expect(await ids(alice, "tomatoes")).toEqual([garden.id]);
  });

  it("matches prefixes and every word of the query", async () => {
    const { alice, kitchen } = await seeded();
    expect(await ids(alice, "cabin")).toEqual([kitchen.id]);
    expect(await ids(alice, "repaint walls")).toEqual([kitchen.id]);
    expect(await ids(alice, "repaint tomatoes")).toEqual([]);
  });

  it("finds an item despite a one-letter typo", async () => {
    const { alice, kitchen, garden } = await seeded();
    expect(await ids(alice, "kitchn")).toEqual([kitchen.id]);
    expect(await ids(alice, "tomatos")).toEqual([garden.id]);
  });

  it("finds items by their tag names", async () => {
    const { alice, garden } = await seeded();
    const image = await alice.items.insert({ kind: "image", ...imageFile(), createdAt: at(3) });
    await alice.tags.addToItem(image.id, "Memes");
    await alice.tags.addToItem(garden.id, "memes");
    expect(new Set(await ids(alice, "memes"))).toEqual(new Set([image.id, garden.id]));
    expect(new Set(await ids(alice, "meme"))).toEqual(new Set([image.id, garden.id]));
    expect(await ids(alice, "mems")).toHaveLength(2);
  });

  it("ranks better matches first and breaks ties with newest first", async () => {
    const { alice } = await setup();
    const weak = await alice.items.insert({
      kind: "note",
      body: "a long note that mentions recipes once among many other unrelated words",
      createdAt: at(5),
    });
    const strong = await alice.items.insert({
      kind: "note",
      title: "recipes",
      body: "recipes",
      createdAt: at(1),
    });
    expect(await ids(alice, "recipes")).toEqual([strong.id, weak.id]);

    const older = await alice.items.insert({ kind: "note", body: "zebra", createdAt: at(10) });
    const newer = await alice.items.insert({ kind: "note", body: "zebra", createdAt: at(11) });
    expect(await ids(alice, "zebra")).toEqual([newer.id, older.id]);
  });

  it("paginates and reports the total", async () => {
    const { alice } = await setup();
    const made = [];
    for (let i = 0; i < 5; i++) {
      made.push(await alice.items.insert({ kind: "note", body: "pagination", createdAt: at(i) }));
    }
    const first = await alice.items.search("pagination", { limit: 2, offset: 0 });
    const last = await alice.items.search("pagination", { limit: 2, offset: 4 });
    expect(first.total).toBe(5);
    expect(first.items.map((item) => item.id)).toEqual([made[4].id, made[3].id]);
    expect(last.items.map((item) => item.id)).toEqual([made[0].id]);
  });

  it("leaves out trashed items and other users' items", async () => {
    const { alice, bob, kitchen } = await seeded();
    await bob.items.insert({ kind: "note", body: "cabinets at bobs place" });
    expect(await ids(alice, "cabinets")).toEqual([kitchen.id]);
    expect(await ids(bob, "kitchen")).toEqual([]);
    await alice.items.trash(kitchen.id);
    expect(await ids(alice, "cabinets")).toEqual([]);
  });

  it("does not match another user's tags", async () => {
    const { alice, bob } = await seeded();
    const theirs = await bob.items.insert({ kind: "note", body: "unrelated" });
    await bob.tags.addToItem(theirs.id, "secrets");
    expect(await ids(alice, "secrets")).toEqual([]);
    expect(await ids(bob, "secrets")).toEqual([theirs.id]);
  });

  it("returns nothing for an empty or symbol-only query", async () => {
    const { alice } = await seeded();
    expect(await alice.items.search("   ", page)).toEqual({ items: [], total: 0 });
    expect(await alice.items.search("!!! ???", page)).toEqual({ items: [], total: 0 });
  });

  it("restores the fuzzy threshold when run inside a larger transaction", async () => {
    const { db, kitchen } = await seeded();
    await db.transaction(async (tx) => {
      const setting = async () =>
        (
          await tx.execute(
            sql`select current_setting('pg_trgm.word_similarity_threshold') as value`,
          )
        ).rows[0] as { value: string };
      const before = await setting();
      const scoped = library(tx as never, "alice");
      expect((await scoped.items.search("kitchn", page)).items.map((i) => i.id)).toEqual([
        kitchen.id,
      ]);
      expect(await setting()).toEqual(before);
    });
  });

  it("treats query operators as plain text", async () => {
    const { alice, kitchen } = await seeded();
    expect(await ids(alice, "kitchen | & ! ( ) :*")).toEqual([kitchen.id]);
  });
});

describe("library bulk tagging", () => {
  it("tags many items at once and counts only the ones that are tagged", async () => {
    const { alice, bob } = await setup();
    const a = await alice.items.insert({ kind: "note", body: "a" });
    const b = await alice.items.insert({ kind: "image", ...imageFile() });
    const other = await bob.items.insert({ kind: "note", body: "b" });
    expect(await alice.tags.addToItems([a.id, b.id, a.id, other.id, "nope"], "Bulk")).toBe(2);
    expect(await alice.tags.listWithCounts()).toMatchObject([{ name: "Bulk", count: 2 }]);
    expect(await bob.tags.forItem(other.id)).toEqual([]);
  });
});

describe("library tag aliases", () => {
  async function withHumor() {
    const { db, alice, bob } = await setup();
    const humor = await alice.tags.insert({ name: "humor" });
    const added = await alice.tags.addAlias(humor.id, " LOL ");
    return { db, alice, bob, humor, added };
  }

  it("stores a trimmed alias for a tag and lists it", async () => {
    const { alice, humor, added } = await withHumor();
    expect(added).toMatchObject({ ok: true, alias: { alias: "LOL" } });
    expect(await alice.tags.aliasesFor(humor.id)).toMatchObject([{ alias: "LOL" }]);
  });

  it("applies the canonical tag when an alias is used, once, even with both names", async () => {
    const { alice, humor } = await withHumor();
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(item.id, "lol");
    await alice.tags.addToItem(item.id, "Humor");
    expect(await alice.tags.forItem(item.id)).toEqual([{ id: humor.id, name: "humor" }]);
    expect(await alice.tags.list()).toHaveLength(1);
  });

  it("filters by an alias exactly like the canonical tag", async () => {
    const { alice, humor } = await withHumor();
    const a = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(a.id, "humor");
    const byAlias = await alice.items.listBoard({ limit: 10, offset: 0, tag: "lol" });
    const byName = await alice.items.listBoard({ limit: 10, offset: 0, tag: humor.name });
    expect(byAlias.map((r) => r.id)).toEqual([a.id]);
    expect(byAlias.map((r) => r.id)).toEqual(byName.map((r) => r.id));
    expect(await alice.items.countBoard(undefined, "LoL")).toMatchObject({ total: 1 });
  });

  it("resolves an alias to its canonical name and leaves other names alone", async () => {
    const { alice } = await withHumor();
    expect(await alice.tags.resolveName(" lol ")).toBe("humor");
    expect(await alice.tags.resolveName("Humor")).toBe("humor");
    expect(await alice.tags.resolveName("unknown ")).toBe("unknown");
  });

  it("finds a tag by name or alias and says which matched", async () => {
    const { alice, humor } = await withHumor();
    expect(await alice.tags.find(" humor ")).toMatchObject({
      tag: { id: humor.id },
      viaAlias: false,
    });
    expect(await alice.tags.find("HUMOR")).toMatchObject({ viaAlias: false });
    expect(await alice.tags.find("lol")).toMatchObject({ tag: { id: humor.id }, viaAlias: true });
    expect(await alice.tags.find("unknown")).toBeNull();
  });

  it("does not find another user's tag", async () => {
    const { alice, bob, humor } = await withHumor();
    expect(await bob.tags.find(humor.name)).toBeNull();
    expect(await bob.tags.find("lol")).toBeNull();
    expect(await alice.tags.find(humor.name)).not.toBeNull();
  });

  it("rejects an alias that equals a tag name or another alias, in any case", async () => {
    const { alice, humor } = await withHumor();
    const cats = await alice.tags.insert({ name: "Cats" });
    expect(await alice.tags.addAlias(humor.id, "CATS")).toEqual({ ok: false, reason: "taken" });
    expect(await alice.tags.addAlias(humor.id, "humor")).toEqual({ ok: false, reason: "taken" });
    expect(await alice.tags.addAlias(cats.id, "lol")).toEqual({ ok: false, reason: "taken" });
    expect(await alice.tags.addAlias(cats.id, "  ")).toEqual({ ok: false, reason: "empty" });
    expect(await alice.tags.aliasesFor(cats.id)).toEqual([]);
  });

  it("refuses to create a tag named like an alias", async () => {
    const { alice } = await withHumor();
    await expect(alice.tags.insert({ name: "lol" })).rejects.toThrow("already in use");
  });

  it("removes an alias without touching the tag", async () => {
    const { alice, humor, added } = await withHumor();
    if (!added.ok) throw new Error("setup");
    expect(await alice.tags.removeAlias(added.alias.id)).toBe(true);
    expect(await alice.tags.removeAlias(added.alias.id)).toBe(false);
    expect(await alice.tags.aliasesFor(humor.id)).toEqual([]);
    expect(await alice.tags.list()).toHaveLength(1);
    expect(await alice.tags.resolveName("lol")).toBe("lol");
  });

  it("deletes a tag's aliases with the tag", async () => {
    const { db, alice, humor } = await withHumor();
    await db.delete(tags).where(eq(tags.id, humor.id));
    expect(await db.select().from(tagAliases)).toEqual([]);
    expect(await alice.tags.resolveName("lol")).toBe("lol");
  });

  it("offers tag names and aliases as suggestions", async () => {
    const { alice } = await withHumor();
    await alice.tags.insert({ name: "cats" });
    expect(await alice.tags.suggestions()).toEqual(["cats", "humor", "LOL"]);
  });

  it("keeps one user's aliases from affecting another's tags", async () => {
    const { alice, bob, humor } = await withHumor();
    const item = await bob.items.insert({ kind: "image", ...imageFile() });
    expect(await bob.tags.resolveName("lol")).toBe("lol");
    await bob.tags.addToItem(item.id, "lol");
    expect((await bob.tags.forItem(item.id)).map((t) => t.name)).toEqual(["lol"]);
    expect(await bob.tags.addAlias(humor.id, "x")).toEqual({ ok: false, reason: "not-found" });
    expect(await bob.tags.removeAlias((await alice.tags.aliasesFor(humor.id))[0].id)).toBe(false);
    expect(await bob.tags.aliasesFor(humor.id)).toEqual([]);
    expect(await bob.items.countBoard(undefined, "humor")).toMatchObject({ total: 0 });
  });
});

describe("tag name and alias uniqueness in the database", () => {
  it("refuses a tag whose name is already an alias, even bypassing the library", async () => {
    const { db, alice } = await setup();
    const humor = await alice.tags.insert({ name: "humor" });
    await alice.tags.addAlias(humor.id, "lol");
    await expect(db.insert(tags).values({ userId: "alice", name: "LOL" })).rejects.toMatchObject({
      cause: { message: expect.stringContaining("is already an alias") },
    });
  });

  it("refuses an alias that is already a tag name, even bypassing the library", async () => {
    const { db, alice } = await setup();
    const humor = await alice.tags.insert({ name: "humor" });
    await alice.tags.insert({ name: "Cats" });
    await expect(
      db.insert(tagAliases).values({ userId: "alice", tagId: humor.id, alias: "cats" }),
    ).rejects.toMatchObject({
      cause: { message: expect.stringContaining("is already a tag name") },
    });
  });

  it("keeps the rule per user, so another user can use the same name", async () => {
    const { alice, bob } = await setup();
    const humor = await alice.tags.insert({ name: "humor" });
    await alice.tags.addAlias(humor.id, "lol");
    const theirs = await bob.tags.insert({ name: "lol" });
    expect(theirs.userId).toBe("bob");
  });

  it("does not let another user's alias filter or tag their items", async () => {
    const { alice, bob } = await setup();
    const humor = await alice.tags.insert({ name: "humor" });
    await alice.tags.addAlias(humor.id, "lol");
    const item = await alice.items.insert({ kind: "image", ...imageFile() });
    await alice.tags.addToItem(item.id, "humor");
    expect(await bob.items.countBoard(undefined, "lol")).toMatchObject({ total: 0 });
    expect(await alice.items.countBoard(undefined, "lol")).toMatchObject({ total: 1 });
  });
});

describe("library parent tags", () => {
  async function withTags(...names: string[]) {
    const { db, alice, bob } = await setup();
    const made: Record<string, { id: string; name: string }> = {};
    for (const name of names) made[name] = await alice.tags.insert({ name });
    return { db, alice, bob, t: made };
  }
  const names = (rows: { name: string }[]) => rows.map((row) => row.name);

  it("lets a tag have two parents and lists direct edges", async () => {
    const { alice, t } = await withTags("cat", "pet", "animal");
    expect(await alice.tags.addParent(t.cat.id, t.pet.id)).toEqual({ ok: true });
    expect(await alice.tags.addParent(t.cat.id, t.animal.id)).toEqual({ ok: true });
    expect(names(await alice.tags.parentsOf(t.cat.id))).toEqual(["animal", "pet"]);
    expect(names(await alice.tags.childrenOf(t.pet.id))).toEqual(["cat"]);
  });

  it("returns each tag once through a diamond", async () => {
    const { alice, t } = await withTags("A", "B", "C", "D");
    await alice.tags.addParent(t.A.id, t.B.id);
    await alice.tags.addParent(t.A.id, t.C.id);
    await alice.tags.addParent(t.B.id, t.D.id);
    await alice.tags.addParent(t.C.id, t.D.id);
    expect(names(await alice.tags.descendants(t.D.id))).toEqual(["A", "B", "C"]);
    expect(names(await alice.tags.ancestors(t.A.id))).toEqual(["B", "C", "D"]);
    expect(await alice.tags.ancestors(t.D.id)).toEqual([]);
  });

  it("follows longer chains", async () => {
    const { alice, t } = await withTags("a", "b", "c", "d");
    await alice.tags.addParent(t.b.id, t.a.id);
    await alice.tags.addParent(t.c.id, t.b.id);
    await alice.tags.addParent(t.d.id, t.c.id);
    expect(names(await alice.tags.descendants(t.a.id))).toEqual(["b", "c", "d"]);
    expect(names(await alice.tags.ancestors(t.d.id))).toEqual(["a", "b", "c"]);
  });

  it("rejects direct and indirect cycles and changes nothing", async () => {
    const { alice, t } = await withTags("a", "b", "c");
    await alice.tags.addParent(t.b.id, t.a.id);
    await alice.tags.addParent(t.c.id, t.b.id);
    expect(await alice.tags.addParent(t.a.id, t.b.id)).toEqual({ ok: false, reason: "cycle" });
    expect(await alice.tags.addParent(t.a.id, t.c.id)).toEqual({ ok: false, reason: "cycle" });
    expect(await alice.tags.addParent(t.a.id, t.a.id)).toEqual({ ok: false, reason: "same" });
    expect(await alice.tags.parentsOf(t.a.id)).toEqual([]);
  });

  it("refuses a duplicate edge and a database self-edge", async () => {
    const { db, alice, t } = await withTags("a", "b");
    await alice.tags.addParent(t.a.id, t.b.id);
    expect(await alice.tags.addParent(t.a.id, t.b.id)).toEqual({ ok: false, reason: "exists" });
    await expect(
      db.insert(tagParents).values({ userId: "alice", childId: t.a.id, parentId: t.a.id }),
    ).rejects.toThrow(/Failed query: insert into "tag_parent"/);
  });

  it("removes an edge without touching either tag", async () => {
    const { alice, t } = await withTags("a", "b");
    await alice.tags.addParent(t.a.id, t.b.id);
    expect(await alice.tags.removeParent(t.a.id, t.b.id)).toBe(true);
    expect(await alice.tags.removeParent(t.a.id, t.b.id)).toBe(false);
    expect(await alice.tags.list()).toHaveLength(2);
  });

  it("drops a deleted tag's edges but keeps its children and parents", async () => {
    const { db, alice, t } = await withTags("child", "mid", "top");
    await alice.tags.addParent(t.child.id, t.mid.id);
    await alice.tags.addParent(t.mid.id, t.top.id);
    await db.delete(tags).where(eq(tags.id, t.mid.id));
    expect(await alice.tags.parentsOf(t.child.id)).toEqual([]);
    expect(await alice.tags.childrenOf(t.top.id)).toEqual([]);
    expect(names(await alice.tags.list())).toEqual(["child", "top"]);
  });

  it("does not store implied tags on items", async () => {
    const { db, alice, t } = await withTags("cat", "animal");
    await alice.tags.addParent(t.cat.id, t.animal.id);
    const item = await alice.items.insert({ kind: "note", body: "x" });
    await alice.tags.addToItems([item.id], "cat");
    expect(await db.select().from(itemTags)).toHaveLength(1);
  });

  it("keeps one user from reading or linking another user's tags", async () => {
    const { alice, bob, t } = await withTags("a", "b");
    const theirs = await bob.tags.insert({ name: "x" });
    await alice.tags.addParent(t.a.id, t.b.id);
    expect(await bob.tags.parentsOf(t.a.id)).toEqual([]);
    expect(await bob.tags.descendants(t.b.id)).toEqual([]);
    expect(await bob.tags.addParent(t.a.id, theirs.id)).toEqual({ ok: false, reason: "not-found" });
    expect(await bob.tags.addParent(theirs.id, t.b.id)).toEqual({ ok: false, reason: "not-found" });
    expect(await bob.tags.removeParent(t.a.id, t.b.id)).toBe(false);
    expect(await alice.tags.parentsOf(t.a.id)).toHaveLength(1);
  });

  it("ignores ids that are not uuids", async () => {
    const { alice } = await setup();
    expect(await alice.tags.descendants("nope")).toEqual([]);
    expect(await alice.tags.addParent("nope", "nada")).toEqual({ ok: false, reason: "not-found" });
    expect(await alice.tags.removeParent("nope", "nada")).toBe(false);
  });
});
