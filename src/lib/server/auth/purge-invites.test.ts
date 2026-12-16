import { describe, expect, it } from "vite-plus/test";
import { invite } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { INVITE_RETENTION_MS, purgeInvites } from "./purge-invites";

const now = new Date("2026-06-01T00:00:00Z");
const ago = (ms: number) => new Date(now.getTime() - ms);
const day = 24 * 60 * 60 * 1000;

async function setup() {
  const db = await createTestDb();
  await createTestUser(db, "u1");
  let n = 0;
  async function add(values: Partial<typeof invite.$inferInsert>) {
    await db.insert(invite).values({
      tokenHash: `t${n++}`,
      createdBy: "u1",
      expiresAt: new Date(now.getTime() + day),
      ...values,
    });
    return `t${n - 1}`;
  }
  const remaining = async () => (await db.select().from(invite)).map((row) => row.tokenHash).sort();
  return { db, add, remaining };
}

describe("purgeInvites", () => {
  it("removes invites that expired more than 30 days ago", async () => {
    const { db, add, remaining } = await setup();
    await add({ expiresAt: ago(INVITE_RETENTION_MS + day) });
    const recent = await add({ expiresAt: ago(day) });
    expect(await purgeInvites(db, now)).toBe(1);
    expect(await remaining()).toEqual([recent]);
  });

  it("removes invites used more than 30 days ago", async () => {
    const { db, add, remaining } = await setup();
    await add({ usedAt: ago(INVITE_RETENTION_MS + day) });
    const recent = await add({ usedAt: ago(day) });
    expect(await purgeInvites(db, now)).toBe(1);
    expect(await remaining()).toEqual([recent]);
  });

  it("keeps unused invites that have not expired", async () => {
    const { db, add, remaining } = await setup();
    const open = await add({ createdAt: ago(60 * day) });
    expect(await purgeInvites(db, now)).toBe(0);
    expect(await remaining()).toEqual([open]);
  });

  it("does not touch the first-user claim", async () => {
    const { db, remaining } = await setup();
    const { appSetup } = await import("../db/schema");
    await db.insert(appSetup).values({ firstUserId: "u1", claimedAt: ago(365 * day) });
    await purgeInvites(db, now);
    expect(await db.select().from(appSetup)).toHaveLength(1);
    expect(await remaining()).toEqual([]);
  });
});
