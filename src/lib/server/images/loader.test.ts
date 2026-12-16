import { describe, expect, it } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { createMemoryStorage } from "../storage/test-helpers";
import { loadImageItem, loadOriginal, readAll } from "./loader";

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  await createTestUser(db, "u2");
  const storage = createMemoryStorage();
  return { db, storage };
}

describe("readAll", () => {
  it("collects a stream into bytes", async () => {
    const body = new Response(new Uint8Array([1, 2, 3])).body!;
    expect(await readAll(body)).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe("loadOriginal", () => {
  it("returns the item and its stored original for the owner", async () => {
    const { db, storage } = await setup();
    await storage.put("k", new Uint8Array([9]), "image/png");
    const [row] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", storageKey: "k", mimeType: "image/png" })
      .returning();
    const loaded = await loadOriginal(row.id, "u1", { db, storage });
    expect(loaded?.storageKey).toBe("k");
    expect(loaded?.original).toBeTruthy();
  });

  it("returns an empty original when the object is missing", async () => {
    const { db, storage } = await setup();
    const [row] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", storageKey: "gone", mimeType: "image/png" })
      .returning();
    const loaded = await loadOriginal(row.id, "u1", { db, storage });
    expect(loaded?.original).toBeFalsy();
  });

  it("does not load another user's item, a non-image or an unknown id", async () => {
    const { db, storage } = await setup();
    const [image] = await db
      .insert(items)
      .values({ userId: "u1", kind: "image", storageKey: "k", mimeType: "image/png" })
      .returning();
    const [note] = await db.insert(items).values({ userId: "u1", kind: "note" }).returning();
    expect(await loadImageItem(image.id, "u2", { db, storage })).toBeUndefined();
    expect(await loadImageItem(note.id, "u1", { db, storage })).toBeUndefined();
    expect(await loadImageItem("nope", "u1", { db, storage })).toBeUndefined();
  });
});
