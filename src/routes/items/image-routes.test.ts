import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../lib/server/db/schema";
import { createTestDb, createTestUser } from "../../lib/server/db/test-helpers";
import { createMemoryStorage } from "../../lib/server/storage/test-helpers";
import { displayKey, thumbnailKey } from "../../lib/server/storage/keys";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));
const testStorage = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../lib/server/storage", () => ({ getStorage: () => testStorage.current }));
vi.mock("../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const original = await import("./[id]/original/+server");
const thumbnail = await import("./[id]/thumbnail/+server");
const display = await import("./[id]/display/+server");

const routes = { original, thumbnail, display } as const;
const keys = { original: "k.png", thumbnail: thumbnailKey("k.png"), display: displayKey("k.png") };

let itemId: string;

beforeEach(async () => {
  const db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const storage = createMemoryStorage();
  for (const key of Object.values(keys))
    await storage.put(key, new Uint8Array([1, 2, 3]), "image/png");
  const [row] = await db
    .insert(items)
    .values({ userId: "alice", kind: "image", storageKey: "k.png", mimeType: "image/png" })
    .returning();
  itemId = row.id;
  testDb.current = db;
  testStorage.current = storage;
});

const call = (route: (typeof routes)[keyof typeof routes], user: unknown, id = itemId) =>
  route.GET({ params: { id }, locals: { user } } as never);

describe.each(Object.entries(routes))("GET /items/:id/%s", (name, route) => {
  it("serves the owner's image", async () => {
    expect((await call(route, { id: "alice" })).status).toBe(200);
  });
  it("denies another user", async () => {
    await expect(call(route, { id: "bob" })).rejects.toMatchObject({ status: 404 });
  });
  it("denies an unauthenticated request", async () => {
    await expect(call(route, null)).rejects.toMatchObject({ status: 401 });
  });
  it(`never reads the ${name} object for another user`, async () => {
    expect(Object.keys(keys)).toContain(name);
    const storage = testStorage.current as ReturnType<typeof createMemoryStorage>;
    const get = vi.spyOn(storage, "get");
    await expect(call(route, { id: "bob" })).rejects.toBeDefined();
    expect(get).not.toHaveBeenCalled();
  });
});
