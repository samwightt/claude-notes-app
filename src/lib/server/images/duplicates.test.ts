import { eq } from "drizzle-orm";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { items, user } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import {
  DEFAULT_DUPLICATE_DISTANCE,
  duplicateDistance,
  findDuplicates,
  findExactDuplicates,
} from "./duplicates";

async function add(
  db: Awaited<ReturnType<typeof createTestDb>>,
  sha: string | null,
  hash: string | null,
  userId = "u1",
) {
  await db
    .insert(user)
    .values({ id: userId, name: userId, email: `${userId}@x` })
    .onConflictDoNothing();
  const [row] = await db
    .insert(items)
    .values({ userId, kind: "image", contentSha256: sha, perceptualHash: hash })
    .returning({ id: items.id });
  return row.id;
}

const ZERO = "0000000000000000";

describe("duplicateDistance", () => {
  afterEach(() => {
    delete process.env.DUPLICATE_MAX_DISTANCE;
  });

  it("defaults to 6 and honours a valid setting", () => {
    expect(DEFAULT_DUPLICATE_DISTANCE).toBe(6);
    expect(duplicateDistance()).toBe(6);
    process.env.DUPLICATE_MAX_DISTANCE = "2";
    expect(duplicateDistance()).toBe(2);
  });

  it("ignores invalid settings", () => {
    for (const bad of ["abc", "-1", "65", "1.5", ""]) {
      process.env.DUPLICATE_MAX_DISTANCE = bad;
      expect(duplicateDistance()).toBe(6);
    }
  });
});

describe("findExactDuplicates", () => {
  it("finds items with the same hash, excluding one", async () => {
    const db = await createTestDb();
    const a = await add(db, "s1", ZERO);
    const b = await add(db, "s1", ZERO);
    await add(db, "s2", ZERO);
    expect(await findExactDuplicates(db, "s1")).toEqual([a, b]);
    expect(await findExactDuplicates(db, "s1", { excludeId: a })).toEqual([b]);
  });
});

describe("findDuplicates", () => {
  it("separates exact matches from near ones, closest first, within the threshold", async () => {
    const db = await createTestDb();
    const item = await add(db, "s1", ZERO);
    const exact = await add(db, "s1", ZERO);
    const close = await add(db, "s2", "0000000000000003");
    const closer = await add(db, "s3", "0000000000000001");
    await add(db, "s4", "00000000000000ff");
    await add(db, "s5", null);

    const result = await findDuplicates(db, item, { maxDistance: 2 });
    expect(result.exact).toEqual([exact]);
    expect(result.near).toEqual([
      { id: closer, distance: 1 },
      { id: close, distance: 2 },
    ]);
  });

  it("uses the configured default threshold", async () => {
    const db = await createTestDb();
    const item = await add(db, "s1", ZERO);
    const six = await add(db, "s2", "000000000000003f");
    await add(db, "s3", "000000000000007f");
    expect((await findDuplicates(db, item)).near).toEqual([{ id: six, distance: 6 }]);
  });

  it("returns only exact matches while the item has no perceptual hash yet", async () => {
    const db = await createTestDb();
    const item = await add(db, "s1", null);
    const exact = await add(db, "s1", ZERO);
    expect(await findDuplicates(db, item)).toEqual({ exact: [exact], near: [] });
  });

  it("returns nothing for unknown ids and notes", async () => {
    const db = await createTestDb();
    expect(await findDuplicates(db, "6f1c1c1e-3f3a-4a3b-9a55-0a8d8f7a1b11")).toEqual({
      exact: [],
      near: [],
    });
    await createTestUser(db, "u1");
    const [note] = await db.insert(items).values({ userId: "u1", kind: "note" }).returning();
    expect(await findDuplicates(db, note.id)).toEqual({ exact: [], near: [] });
  });

  it("can be limited to a scope", async () => {
    const db = await createTestDb();
    const item = await add(db, "s1", ZERO);
    const hidden = await add(db, "s1", ZERO);
    const result = await findDuplicates(db, item, { scope: eq(items.id, item) });
    expect(result).toEqual({ exact: [], near: [] });
    expect(hidden).toBeTruthy();
  });

  it("never matches another user's images when scoped to the owner", async () => {
    const db = await createTestDb();
    const mine = await add(db, "s1", ZERO, "u1");
    const theirs = await add(db, "s1", ZERO, "u2");
    const scope = eq(items.userId, "u1");
    expect(await findDuplicates(db, mine, { scope })).toEqual({ exact: [], near: [] });
    expect(await findDuplicates(db, theirs, { scope })).toEqual({ exact: [], near: [] });
    expect(await findExactDuplicates(db, "s1", { scope })).toEqual([mine]);
  });
});
