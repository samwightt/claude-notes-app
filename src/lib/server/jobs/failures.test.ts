import { eq } from "drizzle-orm";
import { describe, expect, it } from "vite-plus/test";
import { items } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { library } from "../library";
import {
  clearFailure,
  countRepair,
  eventSources,
  recordFailure,
  type FailureKind,
} from "./failures";

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  await createTestUser(db, "u2");
  const [mine] = await db
    .insert(items)
    .values({ userId: "u1", kind: "image", storageKey: "a", mimeType: "image/png" })
    .returning();
  const [theirs] = await db
    .insert(items)
    .values({ userId: "u2", kind: "image", storageKey: "b", mimeType: "image/png" })
    .returning();
  const read = async (id: string) => (await db.select().from(items).where(eq(items.id, id)))[0];
  return { db, mine, theirs, read };
}

const fields = {
  thumbnail: { error: "thumbnailError", at: "thumbnailErrorAt", repairs: "thumbnailRepairs" },
  ocr: { error: "ocrError", at: "ocrErrorAt", repairs: "ocrRepairs" },
} as const;

describe.each(["thumbnail", "ocr"] as FailureKind[])("%s failures", (kind) => {
  const f = fields[kind];

  it("records a failure with its time", async () => {
    const { db, mine, read } = await setup();
    const now = new Date("2026-01-01T00:00:00Z");
    await recordFailure(db, kind, mine, "corrupt", now);
    const row = await read(mine.id);
    expect(row[f.error]).toBe("corrupt");
    expect(row[f.at]).toEqual(now);
  });

  it("adds a failed event with the reason and the task name", async () => {
    const { db, mine } = await setup();
    const now = new Date("2026-01-01T00:00:00Z");
    await recordFailure(db, kind, mine, "corrupt", now);
    const [event] = await library(db, mine.userId).events.list(mine.id);
    expect(event).toMatchObject({
      kind: `${kind}_failed`,
      source: eventSources[kind],
      message: "corrupt",
      createdAt: now,
    });
  });

  it("clears a failure and its repair count", async () => {
    const { db, mine, read } = await setup();
    await recordFailure(db, kind, mine, "corrupt");
    await countRepair(db, kind, mine);
    await clearFailure(db, kind, mine);
    const row = await read(mine.id);
    expect([row[f.error], row[f.at], row[f.repairs]]).toEqual([null, null, 0]);
  });

  it("counts repairs up and down", async () => {
    const { db, mine, read } = await setup();
    await countRepair(db, kind, mine);
    await countRepair(db, kind, mine, 2);
    expect((await read(mine.id))[f.repairs]).toBe(3);
    await countRepair(db, kind, mine, -1);
    expect((await read(mine.id))[f.repairs]).toBe(2);
  });

  it("leaves another user's item with the same id untouched", async () => {
    const { db, mine, theirs, read } = await setup();
    await recordFailure(db, kind, theirs, "theirs");
    await countRepair(db, kind, theirs, 2);
    const spoofed = { id: theirs.id, userId: mine.userId };
    await recordFailure(db, kind, spoofed, "spoofed");
    await countRepair(db, kind, spoofed);
    expect([(await read(theirs.id))[f.error], (await read(theirs.id))[f.repairs]]).toEqual([
      "theirs",
      2,
    ]);
    await clearFailure(db, kind, spoofed);
    expect([(await read(theirs.id))[f.error], (await read(theirs.id))[f.repairs]]).toEqual([
      "theirs",
      2,
    ]);
  });

  it("does not touch the caller's own other items when the id is wrong", async () => {
    const { db, mine, read } = await setup();
    await recordFailure(
      db,
      kind,
      { id: "00000000-0000-0000-0000-000000000000", userId: "u1" },
      "x",
    );
    expect((await read(mine.id))[f.error]).toBeNull();
  });
});
