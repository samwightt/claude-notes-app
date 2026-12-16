import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "#lib/server/test-env.js";
import { items } from "#lib/server/db/schema.js";
import { createTestDb, createTestUser } from "#lib/server/db/test-helpers.js";
import { library } from "#lib/server/library/index.js";
import { NOTE_MAX_LENGTH } from "#lib/notes/limits.js";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("#lib/server/db/index.js", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { POST } = await import("./+server");

let db: Awaited<ReturnType<typeof createTestDb>>;

beforeEach(async () => {
  vi.unstubAllEnvs();
  stubConfigEnv();
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  testDb.current = db;
});

const post = (user: unknown, body: unknown) =>
  POST({
    locals: { user },
    request: new Request("http://localhost/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  } as never) as Promise<Response>;

describe("POST /api/notes quota", () => {
  it("refuses a note with 413 once the user reaches the item limit, without affecting others", async () => {
    stubConfigEnv({ MAX_ITEMS_PER_USER: "1" });
    expect((await post({ id: "alice" }, { body: "one" })).status).toBe(201);
    await expect(post({ id: "alice" }, { body: "two" })).rejects.toMatchObject({ status: 413 });
    expect((await post({ id: "bob" }, { body: "mine" })).status).toBe(201);
    expect(await db.select().from(items)).toHaveLength(2);
  });
});

describe("POST /api/notes", () => {
  it("creates one note row owned by the signed-in user", async () => {
    const response = await post({ id: "alice" }, { body: "first note" });
    expect(response.status).toBe(201);
    const { id } = (await response.json()) as { id: string };
    const rows = await db.select().from(items);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id, userId: "alice", kind: "note", body: "first note" });
    expect(await library(db as never, "bob").items.find(id)).toBeNull();
  });

  it("rejects a blank note", async () => {
    await expect(post({ id: "alice" }, {})).rejects.toMatchObject({ status: 400 });
    await expect(post({ id: "alice" }, { body: "  \n " })).rejects.toMatchObject({ status: 400 });
    expect(await db.select().from(items)).toHaveLength(0);
  });

  it("accepts a note of exactly the maximum length", async () => {
    expect((await post({ id: "alice" }, { body: "x".repeat(NOTE_MAX_LENGTH) })).status).toBe(201);
  });

  it("denies an unauthenticated request", async () => {
    await expect(post(null, { body: "x" })).rejects.toMatchObject({ status: 401 });
    expect(await db.select().from(items)).toHaveLength(0);
  });

  it("rejects malformed or oversized bodies", async () => {
    await expect(post({ id: "alice" }, "not json")).rejects.toMatchObject({ status: 400 });
    await expect(post({ id: "alice" }, { body: 5 })).rejects.toMatchObject({ status: 400 });
    await expect(
      post({ id: "alice" }, { body: "x".repeat(NOTE_MAX_LENGTH + 1) }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await db.select().from(items)).toHaveLength(0);
  });
});
