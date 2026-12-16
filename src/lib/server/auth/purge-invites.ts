import { and, isNotNull, lt, or } from "drizzle-orm";
import type { Database } from "../db/types";
import { invite } from "../db/schema";

export const INVITE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;

export async function purgeInvites(db: Database, now = new Date()) {
  const cutoff = new Date(now.getTime() - INVITE_RETENTION_MS);
  const removed = await db
    .delete(invite)
    .where(
      or(lt(invite.expiresAt, cutoff), and(isNotNull(invite.usedAt), lt(invite.usedAt, cutoff))),
    )
    .returning();
  return removed.length;
}
