import { describe, expect, it, vi } from "vite-plus/test";
import { signInEvent } from "../db/schema";
import { createTestDb, createTestUser } from "../db/test-helpers";
import {
  MAX_FAILURES_PER_DAY,
  SIGN_IN_EVENT_RETENTION_MS,
  deviceLabel,
  listSignInActivity,
  passkeySignInActivity,
  purgeSignInEvents,
  recordSignIn,
} from "./sign-in-activity";

const chromeMac =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
const safariIphone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";

describe("deviceLabel", () => {
  it("names the browser and system from the user agent", () => {
    expect(deviceLabel(chromeMac)).toBe("Chrome on macOS");
    expect(deviceLabel(safariIphone)).toBe("Safari on iOS");
    expect(deviceLabel("Mozilla/5.0 (X11; Linux x86_64) Gecko/20100101 Firefox/130.0")).toBe(
      "Firefox on Linux",
    );
  });

  it("falls back when the user agent is missing or unknown", () => {
    expect(deviceLabel(null)).toBe("Unknown device");
    expect(deviceLabel("curl/8.0")).toBe("Unknown device");
  });
});

describe("sign-in activity", () => {
  it("records successful and failed attempts with a device label only", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const headers = new Headers({ "user-agent": chromeMac, "x-forwarded-for": "203.0.113.9" });
    await recordSignIn(db, "u1", { method: "passkey", success: true, headers });
    await recordSignIn(db, "u1", { method: "password", success: false, headers });

    const rows = await db.select().from(signInEvent);
    expect(rows).toHaveLength(2);
    expect(JSON.stringify(rows)).not.toContain("203.0.113.9");
    expect(JSON.stringify(rows)).not.toContain("Mozilla");
    const activity = await listSignInActivity(db, "u1");
    expect(activity.map((e) => [e.method, e.success, e.device]).sort()).toEqual([
      ["passkey", true, "Chrome on macOS"],
      ["password", false, "Chrome on macOS"],
    ]);
  });

  it("stops logging failures past the daily cap but always logs successes", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    for (let i = 0; i < MAX_FAILURES_PER_DAY + 5; i++) {
      await recordSignIn(db, "u1", { method: "password", success: false });
    }
    await recordSignIn(db, "u1", { method: "passkey", success: true });
    const rows = await listSignInActivity(db, "u1", 100);
    expect(rows.filter((r) => !r.success)).toHaveLength(MAX_FAILURES_PER_DAY);
    expect(rows.filter((r) => r.success)).toHaveLength(1);
  });

  it("never throws, so a logging failure cannot break sign-in", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const db = await createTestDb();
    await expect(
      recordSignIn(db, "no-such-user", { method: "password", success: true }),
    ).resolves.toBeUndefined();
    expect(error).toHaveBeenCalled();
  });

  it("lists newest first and caps the list", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    for (let i = 0; i < 3; i++) {
      await db.insert(signInEvent).values({
        userId: "u1",
        method: "password",
        success: true,
        device: `d${i}`,
        createdAt: new Date(2026, 0, 1 + i),
      });
    }
    expect((await listSignInActivity(db, "u1", 2)).map((e) => e.device)).toEqual(["d2", "d1"]);
  });

  it("never lists another user's activity", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await createTestUser(db, "u2");
    await recordSignIn(db, "u1", { method: "passkey", success: true });
    expect(await listSignInActivity(db, "u2")).toEqual([]);
    expect(await listSignInActivity(db, "u1")).toHaveLength(1);
  });

  it("prunes events older than the retention window", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    const now = new Date("2026-06-01T00:00:00Z");
    const base = { userId: "u1", method: "passkey", success: true, device: "d" } as const;
    await db.insert(signInEvent).values([
      { ...base, createdAt: new Date(now.getTime() - SIGN_IN_EVENT_RETENTION_MS - 1000) },
      { ...base, createdAt: new Date(now.getTime() - 1000) },
    ]);
    expect(await purgeSignInEvents(db, now)).toBe(1);
    expect(await db.select().from(signInEvent)).toHaveLength(1);
  });

  it("is deleted with its user", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await recordSignIn(db, "u1", { method: "passkey", success: true });
    const { user } = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    await db.delete(user).where(eq(user.id, "u1"));
    expect(await db.select().from(signInEvent)).toEqual([]);
  });
});

describe("passkeySignInActivity", () => {
  const hook = (db: Awaited<ReturnType<typeof createTestDb>>) =>
    passkeySignInActivity({ db }).hooks.after[0];

  it("only matches the passkey sign-in verification endpoint", async () => {
    const db = await createTestDb();
    const { matcher } = hook(db);
    expect(matcher({ path: "/passkey/verify-authentication" } as never)).toBe(true);
    expect(matcher({ path: "/passkey/verify-registration" } as never)).toBe(false);
  });

  it("records a passkey sign-in for the session the endpoint created", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await hook(db).handler({
      path: "/passkey/verify-authentication",
      headers: new Headers({ "user-agent": chromeMac }),
      context: { newSession: { user: { id: "u1" } } },
    } as never);
    expect(await listSignInActivity(db, "u1")).toMatchObject([
      { method: "passkey", success: true, device: "Chrome on macOS" },
    ]);
  });

  it("records nothing when no session was created", async () => {
    const db = await createTestDb();
    await hook(db).handler({
      path: "/passkey/verify-authentication",
      context: { newSession: null },
    } as never);
    expect(await db.select().from(signInEvent)).toEqual([]);
  });
});
