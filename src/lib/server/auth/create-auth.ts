import { betterAuth, getCurrentAdapter, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { passkey } from "@better-auth/passkey";
import * as schema from "../db/schema";
import { passkeyOptions } from "../passkey-config";
import { completeRegistration, resolveNewUser } from "./registration";

const inviteModel = {
  id: "invite",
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
  },
} satisfies BetterAuthPlugin;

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
          resolveUser: ({ ctx, context }) => resolveNewUser(ctx.context.adapter, context),
          afterVerification: async ({ ctx, user, context }) => {
            const adapter = await getCurrentAdapter(ctx.context.adapter);
            await completeRegistration(adapter as never, user, context);
          },
        },
      }),
      inviteModel,
      ...plugins,
    ],
  });
}
