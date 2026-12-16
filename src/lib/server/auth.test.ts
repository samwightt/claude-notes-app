import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTestDb } from "./db/test-helpers";
import * as schema from "./db/schema";

const holder = vi.hoisted(() => ({ db: undefined as unknown }));

vi.mock("./db", () => ({
  get db() {
    return holder.db;
  },
}));
vi.mock("$app/server", () => ({ getRequestEvent: () => ({}) }));

const { resolveNewUser } = await import("./auth");

describe("resolveNewUser", () => {
  let db: Awaited<ReturnType<typeof createTestDb>>;

  beforeEach(async () => {
    db = await createTestDb();
    holder.db = db;
  });

  it.each([null, undefined, "", "id-only", "id:", ":name", "id:   "])(
    "rejects missing or incomplete context %j",
    async (context) => {
      await expect(resolveNewUser(context)).rejects.toThrow("Missing registration context");
    },
  );

  it("creates a new user with a placeholder email", async () => {
    expect(await resolveNewUser("u1:Sam")).toEqual({ id: "u1", name: "Sam" });
    const rows = await db.select().from(schema.user);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: "u1", name: "Sam", email: "u1@magpie.invalid" });
  });

  it("keeps colons in the name and trims it", async () => {
    expect(await resolveNewUser("u1:  Sam: the second ")).toEqual({
      id: "u1",
      name: "Sam: the second",
    });
  });

  it("reuses an existing user that has no passkey yet", async () => {
    await db.insert(schema.user).values({ id: "u1", name: "Sam", email: "u1@magpie.invalid" });
    expect(await resolveNewUser("u1:Other")).toEqual({ id: "u1", name: "Sam" });
    expect(await db.select().from(schema.user)).toHaveLength(1);
  });

  it("refuses a user that already has a passkey", async () => {
    await db.insert(schema.user).values({ id: "u1", name: "Sam", email: "u1@magpie.invalid" });
    await db.insert(schema.passkey).values({
      id: "p1",
      userId: "u1",
      publicKey: "k",
      credentialID: "c",
      counter: 0,
      deviceType: "singleDevice",
      backedUp: false,
      createdAt: new Date(),
    });
    await expect(resolveNewUser("u1:Sam")).rejects.toThrow("User already registered");
  });
});
