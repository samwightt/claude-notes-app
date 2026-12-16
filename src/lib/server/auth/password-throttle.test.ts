import { describe, expect, it } from "vite-plus/test";
import { passwordThrottle } from "../db/schema";
import { createTestDb } from "../db/test-helpers";
import {
  THROTTLE_MAX_ATTEMPTS,
  THROTTLE_MAX_LOCK_MS,
  THROTTLE_MEMORY_MS,
  THROTTLE_WINDOW_MS,
  clearAttempts,
  reserveAttempt,
} from "./password-throttle";

const t0 = 1_000_000_000_000;

async function exhaust(db: Awaited<ReturnType<typeof createTestDb>>, name: string, now: number) {
  for (let i = 0; i < THROTTLE_MAX_ATTEMPTS; i++) {
    expect((await reserveAttempt(db, name, now)).allowed).toBe(true);
  }
}

describe("password throttle", () => {
  it("allows the budget, then locks with a retry hint", async () => {
    const db = await createTestDb();
    await exhaust(db, "alice", t0);
    expect(await reserveAttempt(db, "alice", t0)).toEqual({
      allowed: false,
      retryAfterSeconds: THROTTLE_WINDOW_MS / 1000,
    });
    expect((await reserveAttempt(db, "alice", t0 + 1000)).allowed).toBe(false);
  });

  it("does not let other usernames share the budget", async () => {
    const db = await createTestDb();
    await exhaust(db, "alice", t0);
    await reserveAttempt(db, "alice", t0);
    expect((await reserveAttempt(db, "bob", t0)).allowed).toBe(true);
  });

  it("lifts the lock once it expires and resets the count", async () => {
    const db = await createTestDb();
    await exhaust(db, "alice", t0);
    await reserveAttempt(db, "alice", t0);
    const later = t0 + THROTTLE_WINDOW_MS + 1;
    expect((await reserveAttempt(db, "alice", later)).allowed).toBe(true);
  });

  it("does not extend the lock while locked requests keep coming", async () => {
    const db = await createTestDb();
    await exhaust(db, "alice", t0);
    await reserveAttempt(db, "alice", t0);
    for (let i = 1; i < 20; i++) await reserveAttempt(db, "alice", t0 + i * 1000);
    expect((await reserveAttempt(db, "alice", t0 + THROTTLE_WINDOW_MS + 1)).allowed).toBe(true);
  });

  it("doubles the lock on repeated lockouts up to a cap", async () => {
    const db = await createTestDb();
    let now = t0;
    const locks: number[] = [];
    for (let round = 0; round < 5; round++) {
      await exhaust(db, "alice", now);
      const denied = await reserveAttempt(db, "alice", now);
      if (denied.allowed) throw new Error("expected a lock");
      locks.push(denied.retryAfterSeconds * 1000);
      now += denied.retryAfterSeconds * 1000 + 1;
    }
    expect(locks).toEqual([
      THROTTLE_WINDOW_MS,
      THROTTLE_WINDOW_MS * 2,
      THROTTLE_MAX_LOCK_MS,
      THROTTLE_MAX_LOCK_MS,
      THROTTLE_MAX_LOCK_MS,
    ]);
  });

  it("forgets earlier lockouts after a day of quiet", async () => {
    const db = await createTestDb();
    await exhaust(db, "alice", t0);
    await reserveAttempt(db, "alice", t0);
    const quiet = t0 + THROTTLE_MEMORY_MS + 1;
    await exhaust(db, "alice", quiet);
    const denied = await reserveAttempt(db, "alice", quiet);
    expect(denied).toEqual({ allowed: false, retryAfterSeconds: THROTTLE_WINDOW_MS / 1000 });
  });

  it("clears the budget after a successful sign-in", async () => {
    const db = await createTestDb();
    for (let i = 0; i < THROTTLE_MAX_ATTEMPTS - 1; i++) await reserveAttempt(db, "alice", t0);
    await clearAttempts(db, "alice");
    for (let i = 0; i < THROTTLE_MAX_ATTEMPTS; i++) {
      expect((await reserveAttempt(db, "alice", t0)).allowed).toBe(true);
    }
  });

  it("counts concurrent attempts without letting extras through", async () => {
    const db = await createTestDb();
    const results = await Promise.all(
      Array.from({ length: THROTTLE_MAX_ATTEMPTS + 5 }, () => reserveAttempt(db, "alice", t0)),
    );
    expect(results.filter((r) => r.allowed)).toHaveLength(THROTTLE_MAX_ATTEMPTS);
  });

  it("treats very long usernames as one bounded key", async () => {
    const db = await createTestDb();
    const base = "a".repeat(64);
    await exhaust(db, base + "x", t0);
    expect((await reserveAttempt(db, base + "y", t0)).allowed).toBe(false);
  });

  it("drops stale rows for other usernames", async () => {
    const db = await createTestDb();
    await reserveAttempt(db, "old", t0);
    await reserveAttempt(db, "new", t0 + THROTTLE_WINDOW_MS + 1);
    const rows = await db.select().from(passwordThrottle);
    expect(rows.map((r) => r.key)).toEqual(["new"]);
  });
});
