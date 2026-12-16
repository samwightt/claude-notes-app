import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../lib/server/db/schema";
import { createTestDb, createTestUser, imageFile } from "../../lib/server/db/test-helpers";
import { stubConfigEnv } from "../../lib/server/test-env";
import { library } from "../../lib/server/library";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const trash = await import("./[id]/trash/+server");
const restore = await import("./[id]/restore/+server");
const detail = await import("./[id]/+page.server");
const board = await import("../+page.server");
const trashPage = await import("../trash/+page.server");
const duplicates = await import("../api/items/[id]/duplicates/+server");

const trashed = (id: string) =>
  trashPage.load({ locals: { user: { id } } } as never) as Promise<{
    items: Array<{ id: string; kind: string; daysLeft: number }>;
  }>;

let db: Awaited<ReturnType<typeof createTestDb>>;
let itemId: string;

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const [row] = await db
    .insert(items)
    .values({ userId: "alice", kind: "image", ...imageFile() })
    .returning();
  itemId = row.id;
  testDb.current = db;
  stubConfigEnv();
});

const call = (
  route: typeof trash | typeof restore,
  user: unknown,
  id = itemId,
): Promise<Response> => route.POST({ params: { id }, locals: { user } } as never) as never;

describe.each([
  ["trash", trash],
  ["restore", restore],
] as const)("POST /items/:id/%s access", (name, route) => {
  it("denies another user", async () => {
    await library(db as never, "alice").items.trash(itemId);
    await expect(call(route, { id: "bob" })).rejects.toMatchObject({ status: 404 });
    expect(await library(db as never, "alice").items.listTrashed()).toHaveLength(1);
    expect(name).toBeTruthy();
  });
  it("denies an unauthenticated request", async () => {
    await expect(call(route, null)).rejects.toMatchObject({ status: 401 });
  });
  it("404s for an unknown id", async () => {
    await expect(
      call(route, { id: "alice" }, "00000000-0000-4000-8000-000000000000"),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("trashing and restoring", () => {
  it("lets the owner trash and restore an image", async () => {
    expect((await call(trash, { id: "alice" })).status).toBe(204);
    const board1 = (await board.load({
      locals: { user: { id: "alice" } },
      url: new URL("http://localhost/"),
    } as never)) as { total: number };
    expect(board1.total).toBe(0);
    expect((await trashed("alice")).items).toMatchObject([{ id: itemId, daysLeft: 14 }]);

    expect((await call(restore, { id: "alice" })).status).toBe(204);
    expect((await trashed("alice")).items).toEqual([]);
  });

  it("trashes and restores a note, and keeps it from other users", async () => {
    const [note] = await db
      .insert(items)
      .values({ userId: "alice", kind: "note", body: "memo" })
      .returning();
    await expect(call(trash, { id: "bob" }, note.id)).rejects.toMatchObject({ status: 404 });
    expect((await call(trash, { id: "alice" }, note.id)).status).toBe(204);
    expect((await trashed("alice")).items).toMatchObject([
      { id: note.id, kind: "note", name: "memo" },
    ]);
    expect((await call(restore, { id: "alice" }, note.id)).status).toBe(204);
    expect((await trashed("alice")).items).toEqual([]);
  });

  it("trashes and restores a link, shows it in the trash and keeps it from other users", async () => {
    const [link] = await db
      .insert(items)
      .values({
        userId: "alice",
        kind: "link",
        url: "https://example.com/a",
        normalizedUrl: "https://example.com/a",
        fetchStatus: "ready",
        title: "A post",
      })
      .returning();
    await expect(call(trash, { id: "bob" }, link.id)).rejects.toMatchObject({ status: 404 });
    expect((await call(trash, { id: "alice" }, link.id)).status).toBe(204);
    expect((await trashed("alice")).items).toMatchObject([
      { id: link.id, kind: "link", name: "A post", daysLeft: 14 },
    ]);
    await expect(
      detail.load({ locals: { user: { id: "alice" } }, params: { id: link.id } } as never),
    ).rejects.toMatchObject({ status: 404 });
    expect((await call(restore, { id: "alice" }, link.id)).status).toBe(204);
    expect((await trashed("alice")).items).toEqual([]);
  });

  it("conflicts when the image is already in the requested state", async () => {
    await expect(call(restore, { id: "alice" })).rejects.toMatchObject({ status: 409 });
    await call(trash, { id: "alice" });
    await expect(call(trash, { id: "alice" })).rejects.toMatchObject({ status: 409 });
  });

  it("hides a trashed image's detail page and duplicates", async () => {
    await call(trash, { id: "alice" });
    await expect(
      detail.load({ locals: { user: { id: "alice" } }, params: { id: itemId } } as never),
    ).rejects.toMatchObject({ status: 404 });
    const response = (await duplicates.GET({
      locals: { user: { id: "alice" } },
      params: { id: itemId },
    } as never)) as Response;
    expect(await response.json()).toEqual({ exact: [], near: [] });
  });

  it("does not show one user's trash to another", async () => {
    await call(trash, { id: "alice" });
    expect((await trashed("bob")).items).toEqual([]);
  });

  it("denies the trash page to an unauthenticated visitor", async () => {
    await expect(trashPage.load({ locals: { user: null } } as never)).rejects.toMatchObject({
      status: 401,
    });
  });
});
