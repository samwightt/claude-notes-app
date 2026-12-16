import {
  APIError,
  betterAuth,
  getCurrentAdapter,
  type BetterAuthPlugin,
  type DBAdapter,
} from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { passkey } from "@better-auth/passkey";
import * as schema from "../db/schema";
import { passkeyOptions } from "../passkey-config";
import { lastPasskeyGuard } from "./passkey-guard";
import { completeRegistration, inviteFromHeaders, resolveNewUser } from "./registration";

const authModels = {
  id: "magpie-models",
  schema: {
    invite: {
      fields: {
        tokenHash: { type: "string", required: true, unique: true },
        createdBy: { type: "string", required: true },
        createdAt: { type: "date", required: true },
        expiresAt: { type: "date", required: true },
        usedAt: { type: "date", required: false },
        usedBy: { type: "string", required: false },
      },
    },
    appSetup: {
      fields: {
        firstUserId: { type: "string", required: false },
        claimedAt: { type: "date", required: true },
      },
    },
  },
} satisfies BetterAuthPlugin;

type RegistrationCtx = {
  context: { adapter: unknown };
  headers?: Headers;
  body: { createSession?: boolean };
};

export async function afterRegistration(
  ctx: RegistrationCtx,
  user: { id: string; name: string },
  context: string | null | undefined,
) {
  const adapter = await getCurrentAdapter(ctx.context.adapter as never);
  const existing = await (adapter as DBAdapter).findOne({
    model: "user",
    where: [{ field: "id", value: user.id }],
  });
  if (existing) return;
  if (!ctx.body.createSession) {
    throw new APIError("BAD_REQUEST", { message: "Registration must create a session" });
  }
  await completeRegistration(adapter as never, user, context, inviteFromHeaders(ctx.headers));
}

type Options = {
  db: Parameters<typeof drizzleAdapter>[0];
  baseURL?: string;
  secret?: string;
  rpID?: string;
  plugins?: BetterAuthPlugin[];
};

export function createAuth({ db, baseURL, secret, rpID = "localhost", plugins = [] }: Options) {
  return betterAuth({
    baseURL,
    secret,
    database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
    plugins: [
      passkey({
        ...passkeyOptions(rpID),
        registration: {
          requireSession: false,
          resolveUser: ({ ctx, context }) =>
            resolveNewUser(ctx.context.adapter, context, inviteFromHeaders(ctx.headers)),
          afterVerification: ({ ctx, user, context }) => afterRegistration(ctx, user, context),
        },
      }),
      authModels,
      lastPasskeyGuard,
      ...plugins,
    ],
  });
}
