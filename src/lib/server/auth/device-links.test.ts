import { describe, expect, it } from "vite-plus/test";
import { eq } from "drizzle-orm";
import { createTestDb, createTestUser } from "../db/test-helpers";
import { deviceLinks } from "../db/schema";
import {
  assertDeviceLinkCapacity,
  DEVICE_LINK_RETENTION_MS,
  DEVICE_LINK_TTL_MS,
  DeviceLinkLimitError,
  issueDeviceLink,
  issueDeviceLinkWithinLimit,
  listDeviceLinks,
  peekDeviceLink,
  purgeDeviceLinks,
  redeemDeviceLink,
  revokeDeviceLink,
  revokePendingDeviceLinks,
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

describe("device link capacity", () => {
  const now = new Date("2026-03-01T12:00:00Z");

  it("allows links up to the cap and refuses the next one", async () => {
    const { db, alice } = await setup();
    await issueDeviceLink(db, alice, now);
    await assertDeviceLinkCapacity(db, alice, 2, now);
    await issueDeviceLink(db, alice, now);
    await expect(assertDeviceLinkCapacity(db, alice, 2, now)).rejects.toBeInstanceOf(
      DeviceLinkLimitError,
    );
  });

  it("holds the cap under concurrent requests", async () => {
    const { db, alice } = await setup();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => issueDeviceLinkWithinLimit(db, alice, 2, now)),
    );
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(2);
    for (const r of results.filter((r) => r.status === "rejected")) {
      expect(r.reason).toBeInstanceOf(DeviceLinkLimitError);
    }
    expect(await listDeviceLinks(db, alice, now)).toHaveLength(2);
  });

  it("does not count expired, used or revoked links, or another user's", async () => {
    const { db, alice, bob } = await setup();
    const expired = await issueDeviceLink(db, alice, new Date(now.getTime() - 3_600_000));
    const used = await issueDeviceLink(db, alice, now);
    await redeemDeviceLink(db, used.token, now);
    const revoked = await issueDeviceLink(db, alice, now);
    await revokeDeviceLink(db, alice, revoked.id, now);
    await issueDeviceLink(db, bob, now);
    expect(expired.token).toBeTruthy();
    await expect(assertDeviceLinkCapacity(db, alice, 1, now)).resolves.toBeUndefined();
  });
});

describe("revoking pending device links", () => {
  const now = new Date("2026-03-01T12:00:00Z");

  it("revokes only the user's unused links", async () => {
    const { db, alice, bob } = await setup();
    const pending = await issueDeviceLink(db, alice, now);
    const used = await issueDeviceLink(db, alice, now);
    await redeemDeviceLink(db, used.token, now);
    const other = await issueDeviceLink(db, bob, now);
    expect(await revokePendingDeviceLinks(db, alice, now)).toBe(1);
    expect(await redeemDeviceLink(db, pending.token, now)).toBeNull();
    expect(await redeemDeviceLink(db, other.token, now)).toBe(bob);
  });

  it("does nothing when there are none", async () => {
    const { db, alice } = await setup();
    expect(await revokePendingDeviceLinks(db, alice, now)).toBe(0);
  });
});

describe("purgeDeviceLinks", () => {
  const now = new Date("2026-03-10T12:00:00Z");
  const ago = (ms: number) => new Date(now.getTime() - ms);
  const day = DEVICE_LINK_RETENTION_MS;

  it("removes old expired, used and revoked links and keeps recent ones", async () => {
    const { db, alice } = await setup();
    const issue = (at: Date) => issueDeviceLink(db, alice, at);
    await issue(ago(day + 3_600_000 + DEVICE_LINK_TTL_MS));
    const oldUsed = await issue(ago(day * 2));
    await redeemDeviceLink(db, oldUsed.token, ago(day + 1000));
    const oldRevoked = await issue(ago(day * 2));
    await revokeDeviceLink(db, alice, oldRevoked.id, ago(day + 1000));
    const recentExpired = await issue(ago(DEVICE_LINK_TTL_MS + 1000));
    const pending = await issue(now);
    expect(await purgeDeviceLinks(db, now)).toBe(3);
    const left = (await db.select().from(deviceLinks)).map((row) => row.id).sort();
    expect(left).toEqual([recentExpired.id, pending.id].sort());
  });
});
