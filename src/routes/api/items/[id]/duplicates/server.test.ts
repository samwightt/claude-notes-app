import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../../../../lib/server/db/schema";
import { stubConfigEnv } from "../../../../../lib/server/test-env";
import { createTestDb, createTestUser } from "../../../../../lib/server/db/test-helpers";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { GET } = await import("./+server");
const MISSING = "6f1c1c1e-3f3a-4a3b-9a55-0a8d8f7a1b11";
const call = (user: unknown, id: string) => GET({ params: { id }, locals: { user } } as never);

let mine: string;
let twin: string;
let bobsTwin: string;

beforeEach(async () => {
  stubConfigEnv();
  const db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const image = (userId: string) => ({
    userId,
    kind: "image" as const,
    storageKey: `${userId}.png`,
    mimeType: "image/png",
    contentSha256: "same",
  });
  [{ id: mine }, { id: twin }] = await db
    .insert(items)
    .values([image("alice"), image("alice")])
    .returning();
  [{ id: bobsTwin }] = await db.insert(items).values(image("bob")).returning();
  testDb.current = db;
});

describe("GET /api/items/[id]/duplicates", () => {
  it("rejects signed-out requests", async () => {
    await expect(call(null, mine)).rejects.toMatchObject({ status: 401 });
  });

  it("404s on ids that are not UUIDs", async () => {
    await expect(call({ id: "alice" }, "nope")).rejects.toMatchObject({ status: 404 });
  });

  it("404s on an unknown item", async () => {
    await expect(call({ id: "alice" }, MISSING)).rejects.toMatchObject({ status: 404 });
  });

  it("denies another user's item", async () => {
    await expect(call({ id: "bob" }, mine)).rejects.toMatchObject({ status: 404 });
  });

  it("returns only the owner's own matches", async () => {
    const body = await (await call({ id: "alice" }, mine)).json();
    expect(body.exact).toEqual([twin]);
    expect(body.exact).not.toContain(bobsTwin);
  });
});
