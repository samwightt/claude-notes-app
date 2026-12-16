import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { passkey } from "@better-auth/passkey";
import { getRequestEvent } from "$app/server";
import { db } from "./db";
import * as schema from "./db/schema";

// Single-user app: only the very first account may be created.
export const auth = betterAuth({
  baseURL: process.env.ORIGIN,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: { enabled: true },
  databaseHooks: {
    user: {
      create: {
        before: async () => {
          const [existing] = await db.select({ id: schema.user.id }).from(schema.user).limit(1);
          if (existing) throw new Error("Signups are closed");
        },
      },
    },
  },
  plugins: [
    passkey({ rpID: process.env.PASSKEY_RP_ID ?? "localhost", rpName: "Magpie" }),
    sveltekitCookies(getRequestEvent),
  ],
});
