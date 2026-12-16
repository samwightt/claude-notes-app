import { describe, expect, it } from "vite-plus/test";
import { createTestDb, createTestUser } from "./test-helpers";
import { user } from "./auth-schema";

describe("createTestDb", () => {
  it("starts from the migrated schema", async () => {
    const db = await createTestDb();
    await createTestUser(db, "a");
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it("gives each call its own empty database", async () => {
    const first = await createTestDb();
    await createTestUser(first, "only-in-first");
    const second = await createTestDb();
    expect(await second.select().from(user)).toHaveLength(0);
  });
});
