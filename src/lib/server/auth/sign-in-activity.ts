import type { BetterAuthPlugin } from "better-auth";
import { createAuthMiddleware } from "better-auth/api";
import { and, count, desc, eq, gt, lt } from "drizzle-orm";
import type { Database } from "../db/types";
import { signInEvent } from "../db/schema";

export const SIGN_IN_EVENT_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
export const ACTIVITY_LIMIT = 50;
export const MAX_FAILURES_PER_DAY = 20;

type Method = "passkey" | "password" | "link";

const browsers: [RegExp, string][] = [
  [/Edg\//, "Edge"],
  [/OPR\/|Opera/, "Opera"],
  [/Firefox\//, "Firefox"],
  [/Chrome\/|CriOS\//, "Chrome"],
  [/Safari\//, "Safari"],
];

const systems: [RegExp, string][] = [
  [/Windows/, "Windows"],
  [/iPhone|iPad|iPod/, "iOS"],
  [/Android/, "Android"],
  [/Mac OS X|Macintosh/, "macOS"],
  [/CrOS/, "ChromeOS"],
  [/Linux/, "Linux"],
];

export function deviceLabel(userAgent: string | null | undefined) {
  if (!userAgent) return "Unknown device";
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const system = systems.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && system) return `${browser} on ${system}`;
  return browser ?? system ?? "Unknown device";
}

async function failureBudgetSpent(db: Database, userId: string, now: Date) {
  const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const [row] = await db
    .select({ total: count() })
    .from(signInEvent)
    .where(
      and(
        eq(signInEvent.userId, userId),
        eq(signInEvent.success, false),
        gt(signInEvent.createdAt, since),
      ),
    );
  return (row?.total ?? 0) >= MAX_FAILURES_PER_DAY;
}

export async function recordSignIn(
  db: Database,
  userId: string,
  event: { method: Method; success: boolean; headers?: Headers },
  now = new Date(),
) {
  try {
    if (!event.success && (await failureBudgetSpent(db, userId, now))) return;
    await db.insert(signInEvent).values({
      userId,
      method: event.method,
      success: event.success,
      device: deviceLabel(event.headers?.get("user-agent")),
      createdAt: now,
    });
  } catch (error) {
    console.error("Could not record sign-in activity", error);
  }
}

export async function listSignInActivity(db: Database, userId: string, limit = ACTIVITY_LIMIT) {
  const rows = await db
    .select()
    .from(signInEvent)
    .where(eq(signInEvent.userId, userId))
    .orderBy(desc(signInEvent.createdAt))
    .limit(limit);
  return rows.map((row) => ({
    id: row.id,
    method: row.method,
    success: row.success,
    device: row.device,
    createdAt: row.createdAt,
  }));
}

export async function purgeSignInEvents(db: Database, now = new Date()) {
  const cutoff = new Date(now.getTime() - SIGN_IN_EVENT_RETENTION_MS);
  const removed = await db.delete(signInEvent).where(lt(signInEvent.createdAt, cutoff)).returning();
  return removed.length;
}

export function passkeySignInActivity({ db }: { db: Database }) {
  return {
    id: "passkey-sign-in-activity",
    hooks: {
      after: [
        {
          matcher: (ctx) => ctx.path === "/passkey/verify-authentication",
          handler: createAuthMiddleware(async (ctx) => {
            const userId = ctx.context.newSession?.user.id;
            if (!userId) return;
            await recordSignIn(db, userId, {
              method: "passkey",
              success: true,
              headers: ctx.headers,
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
