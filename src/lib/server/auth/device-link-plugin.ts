import { APIError, type BetterAuthPlugin } from "better-auth";
import { createAuthEndpoint } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as v from "valibot";
import { deviceLinkPaths } from "../../device-link-paths";
import type { Database } from "../db/types";
import { DEVICE_SESSION_TTL_MS, redeemDeviceLink } from "./device-links";
import { recordSignIn } from "./sign-in-activity";

const invalid = () =>
  new APIError("UNAUTHORIZED", { message: "This link is invalid or has expired." });

const body = v.object({ token: v.string() });

export function deviceLinkAuth({ db }: { db: Database }) {
  return {
    id: "magpie-device-link",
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
            { expiresAt: new Date(Date.now() + DEVICE_SESSION_TTL_MS) },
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
