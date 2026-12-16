import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "#lib/server/test-env.js";
import { createTestDb, createTestUser, imageFile } from "#lib/server/db/test-helpers.js";
import { library } from "#lib/server/library/index.js";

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
    request: new Request("http://localhost/api/items/tags", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  } as never) as Promise<Response>;

const lib = (id: string) => library(db as never, id);

describe("POST /api/items/tags quota", () => {
  it("refuses a new tag name at the tag limit with 413 and tags nothing", async () => {
    stubConfigEnv({ MAX_TAGS_PER_USER: "1" });
    const item = await lib("alice").items.insert({ kind: "note", body: "n" });
    expect((await post({ id: "alice" }, { ids: [item.id], name: "one" })).status).toBe(200);
    await expect(post({ id: "alice" }, { ids: [item.id], name: "two" })).rejects.toMatchObject({
      status: 413,
    });
    expect((await post({ id: "alice" }, { ids: [item.id], name: "ONE" })).status).toBe(200);
    expect((await lib("alice").tags.listWithCounts()).map((t) => t.name)).toEqual(["one"]);
    const theirs = await lib("bob").items.insert({ kind: "note", body: "b" });
    expect((await post({ id: "bob" }, { ids: [theirs.id], name: "two" })).status).toBe(200);
  });
});

describe("POST /api/items/tags", () => {
  it("tags every listed item, whatever its kind, with one shared tag", async () => {
    const image = await lib("alice").items.insert({ kind: "image", ...imageFile() });
    const note = await lib("alice").items.insert({ kind: "note", body: "n" });
    const response = await post({ id: "alice" }, { ids: [image.id, note.id], name: " Trip " });
    expect(await response.json()).toEqual({ tagged: 2 });
    expect(await lib("alice").tags.list()).toHaveLength(1);
    expect(await lib("alice").tags.forItem(note.id)).toMatchObject([{ name: "Trip" }]);
  });

  it("applies the canonical tag when the name is an alias", async () => {
    const note = await lib("alice").items.insert({ kind: "note", body: "n" });
    const humor = await lib("alice").tags.insert({ name: "humor" });
    await lib("alice").tags.addAlias(humor.id, "lol");
    await post({ id: "alice" }, { ids: [note.id], name: "LOL" });
    expect(await lib("alice").tags.forItem(note.id)).toEqual([{ id: humor.id, name: "humor" }]);
    expect(await lib("alice").tags.list()).toHaveLength(1);
  });

  it("skips items that belong to someone else", async () => {
    const mine = await lib("alice").items.insert({ kind: "note", body: "a" });
    const theirs = await lib("bob").items.insert({ kind: "note", body: "b" });
    const response = await post({ id: "alice" }, { ids: [mine.id, theirs.id], name: "x" });
    expect(await response.json()).toEqual({ tagged: 1 });
    expect(await lib("bob").tags.forItem(theirs.id)).toEqual([]);
    expect(await lib("bob").tags.list()).toEqual([]);
  });

  it("rejects bad payloads", async () => {
    await expect(post({ id: "alice" }, "nope")).rejects.toMatchObject({ status: 400 });
    await expect(post({ id: "alice" }, { ids: [], name: "x" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(post({ id: "alice" }, { ids: ["bad"], name: "x" })).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      post({ id: "alice" }, { ids: ["00000000-0000-4000-8000-000000000000"], name: " " }),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("denies signed-out requests", async () => {
    await expect(post(null, { ids: [], name: "x" })).rejects.toMatchObject({ status: 401 });
  });
});
