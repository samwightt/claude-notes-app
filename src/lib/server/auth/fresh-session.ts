import { APIError, type AuthContext } from "better-auth";

export const FRESH_SESSION_MS = 10 * 60_000;

export const staleSessionMessage = "Sign in again to change your sign-in methods.";

export function isFreshSession(session: { createdAt: Date | string }, now = Date.now()) {
  return now - new Date(session.createdAt).getTime() <= FRESH_SESSION_MS;
}

export function assertFreshSession(session: { createdAt: Date | string }, now = Date.now()) {
  if (!isFreshSession(session, now)) {
    throw new APIError("FORBIDDEN", { message: staleSessionMessage });
  }
}

export async function revokeOtherSessions(ctx: AuthContext, userId: string, keepToken: string) {
  const sessions = await ctx.internalAdapter.listSessions(userId);
  for (const session of sessions) {
    if (session.token !== keepToken) await ctx.internalAdapter.deleteSession(session.token);
  }
}
