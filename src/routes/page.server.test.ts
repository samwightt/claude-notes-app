import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createTestUser, imageFile } from "../lib/server/db/test-helpers";
import { items } from "../lib/server/db/schema";

vi.mock("../lib/server/db", async () => {
  const { createTestDb } = await import("../lib/server/db/test-helpers");
  return { db: await createTestDb() };
});

const { db } = await import("../lib/server/db");
const { load } = await import("./+page.server");

const run = (userId: string, search = "") =>
  load({
    locals: { user: { id: userId } },
    url: new URL(`http://localhost/${search}`),
  } as never) as Promise<{
    page: number;
    pages: number;
    total: number;
    images: Array<{ id: string; name: string | null }>;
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
      { userId: "alice", kind: "note" as const, body: "hi" },
      { userId: "bob", kind: "image" as const, ...imageFile(), originalName: "bob.png" },
    ]);
  });

  it("shows the newest 60 images on page 1", async () => {
    const data = await run("alice");
    expect(data).toMatchObject({ page: 1, pages: 2, total: 61 });
    expect(data.images).toHaveLength(60);
    expect(data.images[0].name).toBe("a60.png");
  });

  it("shows the remainder on page 2", async () => {
    const data = await run("alice", "?page=2");
    expect(data.images.map((image) => image.name)).toEqual(["a0.png"]);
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
    await createTestUser(db as never, "carol");
    await expect(run("carol", "?page=3")).rejects.toMatchObject({ status: 303, location: "/" });
    expect(await run("carol")).toMatchObject({ page: 1, pages: 1, total: 0, images: [] });
  });

  it("only shows the signed-in user's images", async () => {
    const data = await run("bob");
    expect(data.images.map((image) => image.name)).toEqual(["bob.png"]);
  });
});
