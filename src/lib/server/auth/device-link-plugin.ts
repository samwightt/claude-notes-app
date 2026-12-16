import { APIError, type BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as v from "valibot";
import { deviceLinkPaths } from "../../device-link-paths";
import { restrictedSessionMessage, restrictedSessionPaths } from "../authz";
import type { Database } from "../db/types";
import { DEVICE_SESSION_TTL_MS, redeemDeviceLink, revokePendingDeviceLinks } from "./device-links";
import { recordSignIn } from "./sign-in-activity";

const sessionRevokingPaths = ["/revoke-sessions", "/revoke-other-sessions"];

const invalid = () =>
  new APIError("UNAUTHORIZED", { message: "This link is invalid or has expired." });

const body = v.object({ token: v.string() });

export function deviceLinkAuth({ db }: { db: Database }) {
  return {
    id: "magpie-device-link",
    schema: {
      session: {
        fields: {
          viaDeviceLink: { type: "boolean", required: false, defaultValue: false, input: false },
        },
      },
    },
    hooks: {
      before: [
        {
          matcher: (ctx) => (restrictedSessionPaths as readonly string[]).includes(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if ((session?.session as { viaDeviceLink?: boolean } | undefined)?.viaDeviceLink) {
              throw new APIError("FORBIDDEN", { message: restrictedSessionMessage });
            }
          }),
        },
        {
          matcher: (ctx) => sessionRevokingPaths.includes(ctx.path ?? ""),
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (session) await revokePendingDeviceLinks(db, session.user.id);
          }),
        },
      ],
      after: [
        {
          matcher: (ctx) => ctx.path === "/passkey/delete-passkey",
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.context.returned instanceof Error) return;
            const session = await getSessionFromCtx(ctx);
            if (session) await revokePendingDeviceLinks(db, session.user.id);
          }),
        },
      ],
    },
    rateLimit: [
      {
        pathMatcher: (path: string) => path === deviceLinkPaths.redeem,
        window: 60,
        max: 10,
      },
    ],
    endpoints: {
      redeemDeviceLink: createAuthEndpoint(
        deviceLinkPaths.redeem,
        { method: "POST", body: v.any() },
        async (ctx) => {
          const parsed = v.safeParse(body, ctx.body);
          if (!parsed.success) throw invalid();
          const userId = await redeemDeviceLink(db, parsed.output.token);
          if (!userId) throw invalid();
          const session = await ctx.context.internalAdapter.createSession(
            userId,
            true,
            { expiresAt: new Date(Date.now() + DEVICE_SESSION_TTL_MS), viaDeviceLink: true },
            true,
          );
          const user = await ctx.context.internalAdapter.findUserById(userId);
          if (!session || !user) throw new APIError("INTERNAL_SERVER_ERROR");
          await setSessionCookie(ctx, { session, user }, true);
          await recordSignIn(db, userId, { method: "link", success: true, headers: ctx.headers });
          return ctx.json({ ok: true });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
