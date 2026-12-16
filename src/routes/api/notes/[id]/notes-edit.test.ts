import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { items } from "../../../../lib/server/db/schema";
import { createTestDb, createTestUser, imageFile } from "../../../../lib/server/db/test-helpers";
import { library } from "../../../../lib/server/library";
import { NOTE_MAX_LENGTH } from "../../../../lib/notes/excerpt";

const testDb = vi.hoisted(() => ({ current: undefined as unknown }));

vi.mock("../../../../lib/server/db", () => ({
  db: new Proxy(
    {},
    { get: (_, prop) => (testDb.current as Record<string | symbol, unknown>)[prop] },
  ),
}));

const { PUT } = await import("./+server");

let db: Awaited<ReturnType<typeof createTestDb>>;
let noteId: string;

beforeEach(async () => {
  db = await createTestDb();
  await createTestUser(db, "alice");
  await createTestUser(db, "bob");
  testDb.current = db;
  noteId = (await library(db as never, "alice").items.insert({ kind: "note", body: "old" })).id;
});

const put = (user: unknown, body: unknown, id = noteId) =>
  PUT({
    params: { id },
    locals: { user },
    request: new Request(`http://localhost/api/notes/${id}`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  } as never) as Promise<Response>;

const bodyOf = async () => (await library(db as never, "alice").items.find(noteId))?.body;

describe("PUT /api/notes/[id]", () => {
  it("lets the owner replace the note text", async () => {
    expect((await put({ id: "alice" }, { body: "  new text " })).status).toBe(204);
    expect(await bodyOf()).toBe("new text");
  });

  it("accepts a note of exactly the maximum length", async () => {
    expect((await put({ id: "alice" }, { body: "x".repeat(NOTE_MAX_LENGTH) })).status).toBe(204);
  });

  it("denies another user without changing the note", async () => {
    await expect(put({ id: "bob" }, { body: "hijack" })).rejects.toMatchObject({ status: 404 });
    expect(await bodyOf()).toBe("old");
  });

  it("denies an unauthenticated request", async () => {
    await expect(put(null, { body: "x" })).rejects.toMatchObject({ status: 401 });
    expect(await bodyOf()).toBe("old");
  });

  it("rejects blank, malformed and oversized bodies", async () => {
    await expect(put({ id: "alice" }, { body: " \n" })).rejects.toMatchObject({ status: 400 });
    await expect(put({ id: "alice" }, "not json")).rejects.toMatchObject({ status: 400 });
    await expect(put({ id: "alice" }, { body: 5 })).rejects.toMatchObject({ status: 400 });
    await expect(
      put({ id: "alice" }, { body: "x".repeat(NOTE_MAX_LENGTH + 1) }),
    ).rejects.toMatchObject({ status: 400 });
    expect(await bodyOf()).toBe("old");
  });

  it("404s for missing, non-note and trashed items", async () => {
    await expect(
      put({ id: "alice" }, { body: "x" }, "00000000-0000-4000-8000-000000000000"),
    ).rejects.toMatchObject({ status: 404 });
    await expect(put({ id: "alice" }, { body: "x" }, "nope")).rejects.toMatchObject({
      status: 404,
    });
    const [image] = await db
      .insert(items)
      .values({ userId: "alice", kind: "image", ...imageFile() })
      .returning();
    await expect(put({ id: "alice" }, { body: "x" }, image.id)).rejects.toMatchObject({
      status: 404,
    });
    await library(db as never, "alice").items.trash(noteId);
    await expect(put({ id: "alice" }, { body: "x" })).rejects.toMatchObject({ status: 404 });
    expect(await bodyOf()).toBe("old");
  });
});
