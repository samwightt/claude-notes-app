import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { deviceLinks } from "../db/schema";
import {
  DEVICE_LINK_TTL_MS,
  issueDeviceLink,
  listDeviceLinks,
  peekDeviceLink,
  redeemDeviceLink,
  revokeDeviceLink,
} from "./device-links";

async function setup() {
  const db = await createTestDb();
  const alice = await createTestUser(db, "alice");
  const bob = await createTestUser(db, "bob");
  return { db, alice, bob };
}

describe("device links", () => {
  it("stores only a hash and expires in ten minutes", async () => {
    const { db, alice } = await setup();
    const now = new Date("2026-03-01T12:00:00Z");
    const { token, expiresAt } = await issueDeviceLink(db, alice, now);
    expect(token).toHaveLength(43);
    expect(expiresAt.getTime() - now.getTime()).toBe(DEVICE_LINK_TTL_MS);
    const [row] = await db.select().from(deviceLinks);
    expect(row.tokenHash).not.toContain(token);
    expect(row.userId).toBe(alice);
  });

  it("issues a different token every time", async () => {
    const { db, alice } = await setup();
    const a = await issueDeviceLink(db, alice);
    const b = await issueDeviceLink(db, alice);
    expect(a.token).not.toBe(b.token);
  });

  it("redeems once and returns the issuing user", async () => {
    const { db, alice } = await setup();
    const { token } = await issueDeviceLink(db, alice);
    expect(await redeemDeviceLink(db, token)).toBe(alice);
    expect(await redeemDeviceLink(db, token)).toBeNull();
    expect(await peekDeviceLink(db, token)).toBe(false);
  });

  it("lets only one of two simultaneous redemptions win", async () => {
    const { db, alice } = await setup();
    const { token } = await issueDeviceLink(db, alice);
    const results = await Promise.all([redeemDeviceLink(db, token), redeemDeviceLink(db, token)]);
    expect(results.filter((r) => r === alice)).toHaveLength(1);
  });

  it("rejects expired, unknown and malformed tokens", async () => {
    const { db, alice } = await setup();
    const now = new Date("2026-03-01T12:00:00Z");
    const { token } = await issueDeviceLink(db, alice, now);
    const later = new Date(now.getTime() + DEVICE_LINK_TTL_MS);
    expect(await redeemDeviceLink(db, token, later)).toBeNull();
    expect(await peekDeviceLink(db, token, later)).toBe(false);
    expect(await redeemDeviceLink(db, "x".repeat(43), now)).toBeNull();
    expect(await redeemDeviceLink(db, "short", now)).toBeNull();
    expect(await redeemDeviceLink(db, "", now)).toBeNull();
    expect(await redeemDeviceLink(db, token, new Date(later.getTime() - 1))).toBe(alice);
  });

  it("lists only the owner's outstanding links and drops used, revoked and expired ones", async () => {
    const { db, alice, bob } = await setup();
    const now = new Date("2026-03-01T12:00:00Z");
    const live = await issueDeviceLink(db, alice, now);
    const used = await issueDeviceLink(db, alice, now);
    const revoked = await issueDeviceLink(db, alice, now);
    await issueDeviceLink(db, alice, new Date(now.getTime() - DEVICE_LINK_TTL_MS));
    await issueDeviceLink(db, bob, now);
    await redeemDeviceLink(db, used.token, now);
    await revokeDeviceLink(db, alice, revoked.id, now);
    expect((await listDeviceLinks(db, alice, now)).map((l) => l.id)).toEqual([live.id]);
    expect(await listDeviceLinks(db, bob, now)).toHaveLength(1);
  });

  it("revokes a link so it can no longer be used", async () => {
    const { db, alice } = await setup();
    const { id, token } = await issueDeviceLink(db, alice);
    expect(await revokeDeviceLink(db, alice, id)).toBe(true);
    expect(await redeemDeviceLink(db, token)).toBeNull();
    expect(await revokeDeviceLink(db, alice, id)).toBe(false);
  });

  it("does not let one user revoke another user's link", async () => {
    const { db, alice, bob } = await setup();
    const { id, token } = await issueDeviceLink(db, alice);
    expect(await revokeDeviceLink(db, bob, id)).toBe(false);
    expect(await revokeDeviceLink(db, bob, "not-a-uuid")).toBe(false);
    expect(await redeemDeviceLink(db, token)).toBe(alice);
  });

  it("cannot redeem a used link by revoking afterwards", async () => {
    const { db, alice } = await setup();
    const { id, token } = await issueDeviceLink(db, alice);
    await redeemDeviceLink(db, token);
    expect(await revokeDeviceLink(db, alice, id)).toBe(false);
    const [row] = await db.select().from(deviceLinks).where(eq(deviceLinks.id, id));
    expect(row.revokedAt).toBeNull();
  });

  it("is removed when the user is deleted", async () => {
    const { db, alice } = await setup();
    await issueDeviceLink(db, alice);
    const { user } = await import("../db/auth-schema");
    await db.delete(user).where(eq(user.id, alice));
    expect(await db.select().from(deviceLinks)).toHaveLength(0);
  });
});
