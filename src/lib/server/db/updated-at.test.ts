import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { library } from "../library";
import { items } from "./schema";
import { createTestDb, createTestUser, imageFile } from "./test-helpers";

async function setup() {
  const db = await createTestDb();
  const userId = await createTestUser(db, "u1");
  const past = new Date("2020-01-01T00:00:00Z");
  const insert = async (
    values: Partial<typeof items.$inferInsert> & { kind: "note" | "image" | "link" },
  ) => {
    const [row] = await db
      .insert(items)
      .values({
        userId,
        ...(values.kind === "image" ? imageFile() : {}),
        ...values,
        updatedAt: past,
      })
      .returning();
    return row;
  };
  const updatedAt = async (id: string) =>
    (await db.select({ at: items.updatedAt }).from(items).where(eq(items.id, id)))[0].at;
  return { db, userId, past, insert, updatedAt };
}

describe("items.updatedAt", () => {
  it("defaults to the creation time", async () => {
    const db = await createTestDb();
    const userId = await createTestUser(db, "u1");
    const [row] = await db.insert(items).values({ userId, kind: "note" }).returning();
    expect(row.updatedAt).toEqual(row.createdAt);
  });

  it("is bumped by title, body, ocr text and group changes", async () => {
    const { db, past, insert, updatedAt } = await setup();
    const note = await insert({ kind: "note" });
    const image = await insert({ kind: "image" });
    const [group] = await db.insert(items).values({ userId: note.userId, kind: "set" }).returning();
    for (const [id, set] of [
      [note.id, { title: "t" }],
      [note.id, { body: "b" }],
      [image.id, { ocrText: "text" }],
      [image.id, { groupId: group.id, position: 0 }],
    ] as const) {
      await db.update(items).set({ updatedAt: past }).where(eq(items.id, id));
      await db.update(items).set(set).where(eq(items.id, id));
      expect((await updatedAt(id)).getTime()).toBeGreaterThan(past.getTime());
    }
  });

  it("is bumped by trashing and restoring", async () => {
    const { db, userId, past, insert, updatedAt } = await setup();
    const note = await insert({ kind: "note" });
    const lib = library(db, userId);
    await lib.items.trash(note.id);
    expect((await updatedAt(note.id)).getTime()).toBeGreaterThan(past.getTime());
    await db.update(items).set({ updatedAt: past }).where(eq(items.id, note.id));
    await lib.items.restore(note.id);
    expect((await updatedAt(note.id)).getTime()).toBeGreaterThan(past.getTime());
  });

  it("is bumped by editing a note body through the library", async () => {
    const { db, userId, past, insert, updatedAt } = await setup();
    const note = await insert({ kind: "note" });
    await library(db, userId).items.updateNoteBody(note.id, "edited");
    expect((await updatedAt(note.id)).getTime()).toBeGreaterThan(past.getTime());
  });

  it("is not bumped by writes of derived data or by reads", async () => {
    const { db, userId, past, insert, updatedAt } = await setup();
    const image = await insert({ kind: "image" });
    await db
      .update(items)
      .set({
        contentSha256: "a",
        perceptualHash: "b",
        thumbnailError: "x",
        thumbnailErrorAt: new Date(),
        thumbnailRepairs: 1,
        ocrError: "y",
        ocrErrorAt: new Date(),
        ocrRepairs: 1,
        ocrAt: new Date(),
      })
      .where(eq(items.id, image.id));
    await library(db, userId).items.find(image.id);
    expect(await updatedAt(image.id)).toEqual(past);
  });

  it("keeps an explicitly set value", async () => {
    const { db, insert, updatedAt } = await setup();
    const note = await insert({ kind: "note" });
    const at = new Date("2021-05-05T00:00:00Z");
    await db.update(items).set({ title: "t", updatedAt: at }).where(eq(items.id, note.id));
    expect(await updatedAt(note.id)).toEqual(at);
  });

  it("is bumped by link display changes but not by fetch bookkeeping or no-op writes", async () => {
    const { db, past, insert, updatedAt } = await setup();
    const link = await insert({
      kind: "link",
      url: "https://example.com/",
      normalizedUrl: "https://example.com/",
      fetchStatus: "pending",
    });
    await db
      .update(items)
      .set({ fetchError: "e", fetchedAt: new Date(), title: link.title })
      .where(eq(items.id, link.id));
    expect(await updatedAt(link.id)).toEqual(past);
    await db.update(items).set({ siteName: "Example" }).where(eq(items.id, link.id));
    expect((await updatedAt(link.id)).getTime()).toBeGreaterThan(past.getTime());
    await db.update(items).set({ updatedAt: past }).where(eq(items.id, link.id));
    await db.update(items).set({ fetchStatus: "ready" }).where(eq(items.id, link.id));
    expect((await updatedAt(link.id)).getTime()).toBeGreaterThan(past.getTime());
  });
});
