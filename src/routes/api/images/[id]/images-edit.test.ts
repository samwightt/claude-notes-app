import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../../../lib/server/db/schema";
import { createTestDb, createTestUser, imageFile } from "../../../../lib/server/db/test-helpers";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { PUT } = await import("./+server");

let db: Awaited<ReturnType<typeof createTestDb>>;
let imageId: string;

const reload = async () => (await db.select().from(items).where(eq(items.id, imageId)))[0];

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  const [row] = await db
    .insert(items)
    .values({ userId: "alice", kind: "image", ...imageFile(), originalName: "a.png" })
    .returning();
  imageId = row.id;
  testDb.current = db;
});

const put = (user: unknown, body: unknown, id = imageId) =>
  PUT({
    params: { id },
    locals: { user },
    request: new Request("http://localhost/", { method: "PUT", body: JSON.stringify(body) }),
  } as never);

describe("PUT /api/images/:id", () => {
  it("lets the owner set the title and description, trimming and clearing blanks", async () => {
    expect((await put({ id: "alice" }, { title: " Sunset ", description: " Bay " })).status).toBe(
      204,
    );
    expect(await reload()).toMatchObject({ title: "Sunset", body: "Bay" });
    await put({ id: "alice" }, { title: "  ", description: "" });
    expect(await reload()).toMatchObject({ title: null, body: null });
  });

  it("denies another user and an unauthenticated request", async () => {
    await expect(put({ id: "bob" }, { title: "x", description: "" })).rejects.toMatchObject({
      status: 404,
    });
    await expect(put(null, { title: "x", description: "" })).rejects.toMatchObject({
      status: 401,
    });
    expect((await reload()).title).toBeNull();
  });

  it("rejects invalid payloads, over-long text, notes and unknown ids", async () => {
    await expect(put({ id: "alice" }, { title: 1 })).rejects.toMatchObject({ status: 400 });
    await expect(
      put({ id: "alice" }, { title: "x".repeat(301), description: "" }),
    ).rejects.toMatchObject({ status: 400 });
    const [note] = await db
      .insert(items)
      .values({ userId: "alice", kind: "note", body: "n" })
      .returning();
    await expect(
      put({ id: "alice" }, { title: "x", description: "" }, note.id),
    ).rejects.toMatchObject({
      status: 404,
    });
    await expect(
      put({ id: "alice" }, { title: "x", description: "" }, "nope"),
    ).rejects.toMatchObject({
      status: 404,
    });
  });
});
