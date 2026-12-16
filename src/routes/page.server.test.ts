import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createTestUser, imageFile } from "../lib/server/db/test-helpers";
import { items } from "../lib/server/db/schema";

vi.mock("../lib/server/db", async () => {
  const { createTestDb } = await import("../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../lib/server/db");
const { load } = await import("./+page.server");
const { library } = await import("../lib/server/library");

const run = (userId: string, search = "") =>
  load({
    locals: { user: { id: userId } },
    url: new URL(`http://localhost/${search}`),
  } as never) as Promise<{
    page: number;
    pages: number;
    total: number;
    counts: { images: number; notes: number };
    boardView: string;
    query: string;
    items: Array<{
      id: string;
      kind: string;
      name: string | null;
      excerpt?: string;
      createdAt: string;
      thumbnailFailed?: boolean;
    }>;
  }>;

describe("/ load", () => {
  it("rejects signed-out requests", async () => {
    await expect(
      load({ locals: { user: null }, url: new URL("http://localhost/") } as never),
    ).rejects.toMatchObject({ status: 401 });
  });

  beforeAll(async () => {
    await createTestUser(db as never, "alice");
    await createTestUser(db as never, "bob");
    await db.insert(items).values([
      ...Array.from({ length: 61 }, (_, i) => ({
        userId: "alice",
        kind: "image" as const,
        ...imageFile(),
        originalName: `a${i}.png`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
      })),
      {
        userId: "alice",
        kind: "note" as const,
        body: "hi there\nsecond line",
        createdAt: new Date(Date.UTC(2025, 0, 1)),
      },
      { userId: "bob", kind: "image" as const, ...imageFile(), originalName: "bob.png" },
    ]);
  });

  it("shows the newest 60 images on page 1", async () => {
    const data = await run("alice");
    expect(data).toMatchObject({ page: 1, pages: 2, total: 62, counts: { images: 61, notes: 1 } });
    expect(data.items).toHaveLength(60);
    expect(data.items[0].name).toBe("a60.png");
  });

  it("includes each item's creation date for the table view", async () => {
    const data = await run("alice", "?page=2");
    expect(data.items[1].createdAt).toBe("2025-01-01T00:00:00.000Z");
  });

  it("returns the stored board view for the signed-in user only", async () => {
    await library(db as never, "bob").settings.setBoardView("table");
    expect((await run("bob")).boardView).toBe("table");
    expect((await run("alice")).boardView).toBe("grid");
  });

  it("shows the remainder on page 2", async () => {
    const data = await run("alice", "?page=2");
    expect(data.items.map((item) => item.name)).toEqual(["a0.png", "hi there"]);
    expect(data.items[1]).toMatchObject({
      kind: "note",
      name: "hi there",
      excerpt: "second line",
    });
  });

  it("treats junk page numbers as page 1", async () => {
    expect((await run("alice", "?page=abc")).page).toBe(1);
    expect((await run("alice", "?page=0")).page).toBe(1);
  });

  it("redirects out-of-range pages to the last page", async () => {
    await expect(run("alice", "?page=9")).rejects.toMatchObject({
      status: 303,
      location: "/?page=2",
    });
  });

  it("redirects to the root when the library is empty and a later page is asked for", async () => {
    await createTestUser(db as never, "wren");
    await expect(run("wren", "?page=3")).rejects.toMatchObject({ status: 303, location: "/" });
    expect(await run("wren")).toMatchObject({ page: 1, pages: 1, total: 0, items: [] });
  });

  it("filters and sorts by date from the URL, keeping the filter on redirects", async () => {
    const data = await run("alice", "?from=2025-01-01&to=2025-01-01&sort=oldest");
    expect(data).toMatchObject({ total: 1, items: [{ name: "hi there" }] });
    expect(data.query).toBe("from=2025-01-01&to=2025-01-01&sort=oldest");
    await expect(run("alice", "?from=2025-01-01&to=2025-01-01&page=4")).rejects.toMatchObject({
      status: 303,
      location: "/?from=2025-01-01&to=2025-01-01",
    });
  });

  it("ignores invalid date params instead of failing", async () => {
    expect((await run("alice", "?field=x&from=2026-02-31&to=nope&tz=abc")).total).toBe(62);
  });

  it("flags images whose thumbnail generation failed", async () => {
    await createTestUser(db as never, "dana");
    await db.insert(items).values([
      { userId: "dana", kind: "image" as const, ...imageFile(), originalName: "ok.png" },
      {
        userId: "dana",
        kind: "image" as const,
        ...imageFile(),
        originalName: "bad.png",
        thumbnailError: "decode failed",
      },
    ]);
    const data = await run("dana");
    expect(Object.fromEntries(data.items.map((item) => [item.name, item.thumbnailFailed]))).toEqual(
      { "ok.png": false, "bad.png": true },
    );
  });

  it("splits note title and body, using the whole body for an explicit title or a very long first line", async () => {
    await createTestUser(db as never, "erin");
    const longLine = "x".repeat(80);
    await db.insert(items).values([
      { userId: "erin", kind: "note" as const, title: "Custom", body: "first\nsecond" },
      { userId: "erin", kind: "note" as const, body: `${longLine}\nrest` },
    ]);
    const data = await run("erin");
    const byName = Object.fromEntries(data.items.map((item) => [item.name, item.excerpt]));
    expect(byName["Custom"]).toBe("first\nsecond");
    expect(Object.values(byName)).toContain(`${longLine}\nrest`);
  });

  it("shows a group as one cell with cover and count, and counts cells for pages", async () => {
    await createTestUser(db as never, "gina");
    const [set] = await db
      .insert(items)
      .values({ userId: "gina", kind: "set" as const, title: "Trip" })
      .returning();
    const members = await db
      .insert(items)
      .values(
        [0, 1, 2].map((position) => ({
          userId: "gina",
          kind: "image" as const,
          ...imageFile(),
          groupId: set.id,
          position,
        })),
      )
      .returning();
    const data = await run("gina");
    expect(data.total).toBe(1);
    expect(data.items).toEqual([
      {
        id: set.id,
        createdAt: expect.any(String),
        kind: "set",
        name: "Trip",
        count: 3,
        coverId: members.find((m) => m.position === 0)!.id,
        thumbnailFailed: false,
      },
    ]);
  });

  it("only shows the signed-in user's images", async () => {
    const data = await run("bob");
    expect(data.items.map((item) => item.name)).toEqual(["bob.png"]);
  });
});

describe("/ load tag filter", () => {
  it("filters the board by the tag in the URL and lists tags with counts", async () => {
    const { library } = await import("../lib/server/library");
    const lib = library(db as never, "alice");
    const [first] = await lib.items.listBoard({ limit: 1, offset: 0 });
    await lib.tags.addToItem(first.id, "starred");
    const result = (await run("alice", "?tag=Starred&sort=oldest")) as unknown as {
      tag: string;
      total: number;
      tags: { name: string; count: number }[];
      query: string;
      items: { id: string }[];
    };
    expect(result.tag).toBe("starred");
    expect(result.total).toBe(1);
    expect(result.items.map((i) => i.id)).toEqual([first.id]);
    expect(result.tags).toEqual([expect.objectContaining({ name: "starred", count: 1 })]);
    expect(result.query).toBe("tag=Starred&sort=oldest");
  });

  it("shows another user no results for the same tag", async () => {
    const result = await run("bob", "?tag=starred");
    expect(result.total).toBe(0);
  });
});

describe("/ load tag filter paging", () => {
  it("pages within a filtered board and redirects past its last page", async () => {
    const { library } = await import("../lib/server/library");
    const lib = library(db as never, "alice");
    const all = await lib.items.listBoard({ limit: 100, offset: 0 });
    for (const row of all.slice(0, 61)) await lib.tags.addToItem(row.id, "many");
    const first = (await run("alice", "?tag=many")) as unknown as {
      pages: number;
      items: unknown[];
    };
    expect(first.pages).toBe(2);
    expect(first.items).toHaveLength(60);
    const second = (await run("alice", "?tag=many&page=2")) as unknown as { items: unknown[] };
    expect(second.items).toHaveLength(1);
    await expect(run("alice", "?tag=many&page=9")).rejects.toMatchObject({
      status: 303,
      location: "/?tag=many&page=2",
    });
  });

  it("leaves trashed items out of results and tag counts", async () => {
    const { library } = await import("../lib/server/library");
    const lib = library(db as never, "alice");
    const [row] = await lib.items.listBoard({ limit: 1, offset: 0, tag: "starred" });
    await lib.items.trash(row.id);
    const result = (await run("alice", "?tag=starred")) as unknown as {
      total: number;
      tags: { name: string; count: number }[];
    };
    expect(result.total).toBe(0);
    expect(result.tags.find((t) => t.name === "starred")?.count).toBe(0);
  });
});

describe("/ load tag aliases", () => {
  it("treats an alias in the URL as the canonical tag", async () => {
    const { library } = await import("../lib/server/library");
    const lib = library(db as never, "alice");
    const tag = (await lib.tags.list()).find((t) => t.name === "starred")!;
    await lib.tags.addAlias(tag.id, "fave");
    const viaAlias = (await run("alice", "?tag=Fave")) as unknown as {
      tag: string;
      total: number;
      items: { id: string }[];
    };
    const viaName = (await run("alice", "?tag=starred")) as unknown as typeof viaAlias;
    expect(viaAlias.tag).toBe("starred");
    expect(viaAlias.total).toBe(viaName.total);
    expect(viaAlias.items.map((i) => i.id)).toEqual(viaName.items.map((i) => i.id));
  });
});

describe("/ load search", () => {
  type Found = {
    search: string;
    total: number;
    pages: number;
    query: string;
    items: { id: string; name: string | null }[];
  };
  const found = (userId: string, q: string) => run(userId, q) as unknown as Promise<Found>;

  beforeAll(async () => {
    await createTestUser(db as never, "ines");
    await db.insert(items).values([
      ...Array.from({ length: 62 }, (_, i) => ({
        userId: "ines",
        kind: "note" as const,
        body: `Zebra note ${i}`,
        createdAt: new Date(Date.UTC(2026, 0, 1, 0, 0, i)),
      })),
      { userId: "ines", kind: "note" as const, body: "Giraffe only" },
      { userId: "bob", kind: "note" as const, body: "Zebra from bob" },
      { userId: "ines", kind: "note" as const, body: "Zebra trashed", deletedAt: new Date() },
    ]);
  });

  it("returns only the matching items of the signed-in user", async () => {
    const result = await found("ines", "?q=giraffe");
    expect(result.search).toBe("giraffe");
    expect(result.total).toBe(1);
    expect(result.items).toHaveLength(1);
  });

  it("pages results and keeps the query", async () => {
    const first = await found("ines", "?q=zebra");
    expect(first.total).toBe(62);
    expect(first.pages).toBe(2);
    expect(first.items).toHaveLength(60);
    expect(first.query).toBe("q=zebra");
    const second = await found("ines", "?q=zebra&page=2");
    expect(second.items).toHaveLength(2);
    expect(second.query).toBe("q=zebra");
  });

  it("redirects a page past the end, keeping the query", async () => {
    await expect(run("ines", "?q=zebra&page=9")).rejects.toMatchObject({
      status: 303,
      location: "/?q=zebra&page=2",
    });
  });

  it("returns an empty result for no matches and ignores blank queries", async () => {
    expect((await found("ines", "?q=nothingmatches")).total).toBe(0);
    const blank = await found("alice", "?q=%20%20");
    expect(blank.search).toBe("");
    expect(blank.total).toBeGreaterThan(0);
  });
});
