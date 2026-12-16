import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../../lib/server/db/schema";
import { createTestDb, createTestUser } from "../../../lib/server/db/test-helpers";
import { stubConfigEnv } from "../../../lib/server/test-env";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));
const enqueue = vi.hoisted(() => vi.fn<(itemId: string, userId: string) => Promise<void>>());

vi.mock("../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));
vi.mock("../../../lib/server/jobs/queue", () => ({ enqueueFetchLink: enqueue }));

const { PATCH } = await import("./[id]/+server");
const { POST: refetch } = await import("../../items/[id]/refetch/+server");
const { load } = await import("../../items/[id]/+page.server");

let db: Awaited<ReturnType<typeof createTestDb>>;
let linkId: string;

const reload = async () => (await db.select().from(items).where(eq(items.id, linkId)))[0];

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const [row] = await db
    .insert(items)
    .values({
      userId: "alice",
      kind: "link",
      url: "https://example.com/a",
      normalizedUrl: "https://example.com/a",
      fetchStatus: "failed",
      fetchError: "HTTP 500",
      title: "Mine",
    })
    .returning();
  linkId = row.id;
  testDb.current = db;
  enqueue.mockReset().mockResolvedValue(undefined);
  stubConfigEnv();
});

const patch = (user: unknown, body: unknown, id = linkId) =>
  PATCH({
    params: { id },
    locals: { user },
    request: new Request("http://localhost/", { method: "PATCH", body: JSON.stringify(body) }),
  } as never);
const post = (user: unknown, id = linkId) => refetch({ params: { id }, locals: { user } } as never);

describe("PATCH /api/links/:id", () => {
  it("lets the owner edit the title and description, and clears blanks", async () => {
    expect((await patch({ id: "alice" }, { title: " New ", description: "Notes" })).status).toBe(
      204,
    );
    expect(await reload()).toMatchObject({ title: "New", body: "Notes" });
    await patch({ id: "alice" }, { title: "", description: "" });
    expect(await reload()).toMatchObject({ title: null, body: null });
  });

  it("denies another user and an unauthenticated request", async () => {
    await expect(patch({ id: "bob" }, { title: "x", description: "" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(patch(null, { title: "x", description: "" })).rejects.toMatchObject({
      status: 401,
    });
    expect((await reload()).title).toBe("Mine");
  });

  it("rejects bad payloads and non-links", async () => {
    await expect(patch({ id: "alice" }, { title: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(
      patch({ id: "alice" }, { title: "x".repeat(301), description: "" }),
    ).rejects.toMatchObject({ status: 400 });
    const [note] = await db
      .insert(items)
      .values({ userId: "alice", kind: "note", body: "n" })
      .returning();
    await expect(
      patch({ id: "alice" }, { title: "x", description: "" }, note.id),
    ).rejects.toMatchObject({ status: 404 });
  });
});

describe("POST /items/:id/refetch", () => {
  it("marks the link pending and enqueues one job for the owner", async () => {
    expect((await post({ id: "alice" })).status).toBe(202);
    expect(enqueue).toHaveBeenCalledExactlyOnceWith(linkId, "alice");
    expect(await reload()).toMatchObject({
      fetchStatus: "pending",
      fetchError: null,
      title: "Mine",
    });
  });

  it("denies another user, an unauthenticated request and trashed links", async () => {
    await expect(post({ id: "bob" })).rejects.toMatchObject({ status: 404 });
    await expect(post(null)).rejects.toMatchObject({ status: 401 });
    await db.update(items).set({ deletedAt: new Date() });
    await expect(post({ id: "alice" })).rejects.toMatchObject({ status: 404 });
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("POST /items/:id/refetch for non-links", () => {
  it("answers 404 for a note and enqueues nothing", async () => {
    const [note] = await db
      .insert(items)
      .values({ userId: "alice", kind: "note", body: "x" })
      .returning();
    await expect(post({ id: "alice" }, note.id)).rejects.toMatchObject({ status: 404 });
    expect(enqueue).not.toHaveBeenCalled();
  });
});

describe("/items/:id load for links", () => {
  it("returns the link with its neighbours for the owner only", async () => {
    const data = (await load({
      locals: { user: { id: "alice" } },
      params: { id: linkId },
    } as never)) as {
      kind: string;
      link: { host: string; status: string; fetchError: string };
      boardPage: number;
    };
    expect(data).toMatchObject({
      kind: "link",
      link: { host: "example.com", status: "failed", fetchError: "HTTP 500" },
      boardPage: 1,
    });
    await expect(
      load({ locals: { user: { id: "bob" } }, params: { id: linkId } } as never),
    ).rejects.toMatchObject({ status: 404 });
    await expect(
      load({ locals: { user: null }, params: { id: linkId } } as never),
    ).rejects.toMatchObject({ status: 401 });
  });
});
