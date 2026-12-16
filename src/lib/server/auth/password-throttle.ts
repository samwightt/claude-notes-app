import { and, eq, lt, ne, or } from "drizzle-orm";
import type { Database, Executor } from "../db/types";
import { passwordThrottle } from "../db/schema";

export const THROTTLE_WINDOW_MS = 15 * 60_000;
export const THROTTLE_MAX_ATTEMPTS = 10;
export const THROTTLE_MAX_LOCK_MS = 60 * 60_000;
export const THROTTLE_MEMORY_MS = 24 * 60 * 60_000;
const MAX_KEY_LENGTH = 64;

export type Reservation = { allowed: true } | { allowed: false; retryAfterSeconds: number };

export const userThrottleKey = (userId: string) => `user:${userId}`;

const keyFor = (username: string) => username.slice(0, MAX_KEY_LENGTH);

async function prune(db: Executor, now: number, keep: string) {
  await db
    .delete(passwordThrottle)
    .where(
      and(
        ne(passwordThrottle.key, keep),
        lt(passwordThrottle.lockedUntil, now),
        or(
          and(
            eq(passwordThrottle.strikes, 0),
            lt(passwordThrottle.windowStart, now - THROTTLE_WINDOW_MS),
          ),
          lt(passwordThrottle.windowStart, now - THROTTLE_MEMORY_MS),
        ),
      ),
    );
}

export async function reserveAttempt(
  db: Database,
  username: string,
  now = Date.now(),
): Promise<Reservation> {
  const key = keyFor(username);
  return db.transaction(async (tx) => {
    await prune(tx, now, key);
    await tx
      .insert(passwordThrottle)
      .values({ key, windowStart: now })
      .onConflictDoNothing({ target: passwordThrottle.key });
    const [row] = await tx
      .select()
      .from(passwordThrottle)
      .where(eq(passwordThrottle.key, key))
      .for("update");
    if (row.lockedUntil > now) {
      return { allowed: false, retryAfterSeconds: Math.ceil((row.lockedUntil - now) / 1000) };
    }
    let { attempts, windowStart, strikes } = row;
    if (now - windowStart >= THROTTLE_WINDOW_MS) {
      if (now - windowStart >= THROTTLE_MEMORY_MS) strikes = 0;
      attempts = 0;
      windowStart = now;
    }
    if (attempts >= THROTTLE_MAX_ATTEMPTS) {
      const lockMs = Math.min(THROTTLE_WINDOW_MS * 2 ** strikes, THROTTLE_MAX_LOCK_MS);
      await tx
        .update(passwordThrottle)
        .set({ attempts: 0, windowStart: now, lockedUntil: now + lockMs, strikes: strikes + 1 })
        .where(eq(passwordThrottle.key, key));
      return { allowed: false, retryAfterSeconds: Math.ceil(lockMs / 1000) };
    }
    await tx
      .update(passwordThrottle)
      .set({ attempts: attempts + 1, windowStart, strikes })
      .where(eq(passwordThrottle.key, key));
    return { allowed: true };
  });
}

export async function clearAttempts(db: Database, username: string) {
  await db.delete(passwordThrottle).where(eq(passwordThrottle.key, keyFor(username)));
}
