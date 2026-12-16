import { randomBytes } from "node:crypto";
import { and, desc, eq, gt, isNull } from "drizzle-orm";
import * as v from "valibot";
import type { Database } from "../db/types";
import { deviceLinks } from "../db/schema";
import { hashToken } from "./registration";

export const DEVICE_LINK_TTL_MS = 10 * 60_000;
export const DEVICE_SESSION_TTL_MS = 30 * 60_000;

const uuid = v.pipe(v.string(), v.uuid());
const tokenShape = v.pipe(v.string(), v.regex(/^[A-Za-z0-9_-]{43}$/));

export async function issueDeviceLink(db: Database, userId: string, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + DEVICE_LINK_TTL_MS);
  const [row] = await db
    .insert(deviceLinks)
    .values({ userId, tokenHash: hashToken(token), createdAt: now, expiresAt })
    .returning();
  return { id: row.id, token, expiresAt };
}

export function listDeviceLinks(db: Database, userId: string, now = new Date()) {
  return db
    .select({
      id: deviceLinks.id,
      createdAt: deviceLinks.createdAt,
      expiresAt: deviceLinks.expiresAt,
    })
    .from(deviceLinks)
    .where(
      and(
        eq(deviceLinks.userId, userId),
        isNull(deviceLinks.usedAt),
        isNull(deviceLinks.revokedAt),
        gt(deviceLinks.expiresAt, now),
      ),
    )
    .orderBy(desc(deviceLinks.createdAt));
}

export async function revokeDeviceLink(db: Database, userId: string, id: string, now = new Date()) {
  if (!v.is(uuid, id)) return false;
  const rows = await db
    .update(deviceLinks)
    .set({ revokedAt: now })
    .where(
      and(
        eq(deviceLinks.userId, userId),
        eq(deviceLinks.id, id),
        isNull(deviceLinks.usedAt),
        isNull(deviceLinks.revokedAt),
      ),
    )
    .returning({ id: deviceLinks.id });
  return rows.length > 0;
}

export function isUsableDeviceLinkToken(token: string) {
  return v.is(tokenShape, token);
}

/** Atomically spends a pending link and returns the user it was issued to, or null. */
export async function redeemDeviceLink(db: Database, token: string, now = new Date()) {
  if (!isUsableDeviceLinkToken(token)) return null;
  const rows = await db
    .update(deviceLinks)
    .set({ usedAt: now })
    .where(
      and(
        eq(deviceLinks.tokenHash, hashToken(token)),
        isNull(deviceLinks.usedAt),
        isNull(deviceLinks.revokedAt),
        gt(deviceLinks.expiresAt, now),
      ),
    )
    .returning({ userId: deviceLinks.userId });
  return rows[0]?.userId ?? null;
}

export async function peekDeviceLink(db: Database, token: string, now = new Date()) {
  if (!isUsableDeviceLinkToken(token)) return false;
  const [row] = await db
    .select({ id: deviceLinks.id })
    .from(deviceLinks)
    .where(
      and(
        eq(deviceLinks.tokenHash, hashToken(token)),
        isNull(deviceLinks.usedAt),
        isNull(deviceLinks.revokedAt),
        gt(deviceLinks.expiresAt, now),
      ),
    )
    .limit(1);
  return !!row;
}
