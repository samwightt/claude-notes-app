import type { DBAdapter } from "better-auth";
import { describe, expect, it } from "vite-plus/test";
import { createTestDb } from "../db/test-helpers";
import { createAuth } from "./create-auth";
import { inviteStatus, pendingInviteWhere, type InviteStatus } from "./invite-state";

const now = new Date("2026-06-01T00:00:00Z");
const before = new Date(now.getTime() - 1000);
const after = new Date(now.getTime() + 1000);

const states: [InviteStatus, { expiresAt: Date; usedAt?: Date; revokedAt?: Date }][] = [
  ["pending", { expiresAt: after }],
  ["expired", { expiresAt: before }],
  ["revoked", { expiresAt: after, revokedAt: before }],
  ["used", { expiresAt: after, usedAt: before }],
  ["used", { expiresAt: before, usedAt: before, revokedAt: before }],
];

describe("invite state", () => {
  it.each(states)("reports %s from the row", (status, fields) => {
    const row = { usedAt: null, revokedAt: null, ...fields };
    expect(inviteStatus(row, now)).toBe(status);
  });

  it.each(states)("matches the database conditions for a %s invite", async (status, fields) => {
    const db = await createTestDb();
    const auth = createAuth({
      db: db as never,
      baseURL: "http://localhost",
      secret: "test-secret-test-secret-test-secret-1234",
    });
    const adapter = (await auth.$context).adapter as unknown as DBAdapter;
    await adapter.create({
      model: "user",
      data: {
        id: "u1",
        name: "u1",
        email: "u1@magpie.invalid",
        emailVerified: false,
        createdAt: now,
        updatedAt: now,
      },
      forceAllowId: true,
    });
    await adapter.create({
      model: "invite",
      data: {
        id: crypto.randomUUID(),
        tokenHash: "t",
        createdBy: "u1",
        createdAt: before,
        ...fields,
      },
      forceAllowId: true,
    });
    const found = await adapter.findOne({ model: "invite", where: pendingInviteWhere(now) });
    expect(found !== null).toBe(status === "pending");
  });
});
