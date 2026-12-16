import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import {
  closeOpenTestClients,
  createTestDb,
  createTestUser,
  openTestClient,
  openTestClientCount,
} from "./test-helpers";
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

describe("test client cleanup", () => {
  let fromPreviousTest: PGlite;
  let fromBeforeAll: PGlite;

  beforeAll(() => {
    fromBeforeAll = openTestClient();
  });

  it("keeps clients opened in beforeAll usable during tests", async () => {
    fromPreviousTest = openTestClient();
    expect((await fromBeforeAll.query("SELECT 1 AS one")).rows).toEqual([{ one: 1 }]);
    expect(openTestClientCount()).toBeGreaterThanOrEqual(2);
  });

  it("closed the previous test's client when that test finished", async () => {
    expect(fromPreviousTest.closed).toBe(true);
    await expect(fromPreviousTest.query("SELECT 1")).rejects.toThrow(/closed/i);
    expect(fromBeforeAll.closed).toBe(false);
  });

  it("closeOpenTestClients closes everything still open", async () => {
    await createTestDb();
    await closeOpenTestClients();
    expect(openTestClientCount()).toBe(0);
    expect(fromBeforeAll.closed).toBe(true);
  });
});
