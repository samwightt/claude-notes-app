import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { passkey } from "@better-auth/passkey";
import { eq } from "drizzle-orm";
import { getRequestEvent } from "$app/server";
import { db } from "./db";
import * as schema from "./db/schema";
import { passkeyOptions } from "./passkey-config";

async function resolveNewUser(context: string | null | undefined) {
  const [id, ...nameParts] = (context ?? "").split(":");
  const name = nameParts.join(":").trim();
  if (!id || !name) throw new Error("Missing registration context");

  const existing = await db.select().from(schema.user).where(eq(schema.user.id, id)).limit(1);
  if (existing[0]) {
    const passkeys = await db
      .select({ id: schema.passkey.id })
      .from(schema.passkey)
      .where(eq(schema.passkey.userId, id))
      .limit(1);
    if (passkeys.length > 0) throw new Error("User already registered");
    return { id, name: existing[0].name };
  }

  await db.insert(schema.user).values({ id, name, email: `${id}@magpie.invalid` });
  return { id, name };
}

export const auth = betterAuth({
  baseURL: process.env.ORIGIN,
  secret: process.env.BETTER_AUTH_SECRET,
  database: drizzleAdapter(db, { provider: "pg", schema }),
  plugins: [
    passkey({
      ...passkeyOptions(process.env.PASSKEY_RP_ID ?? "localhost"),
      registration: {
        requireSession: false,
        resolveUser: ({ context }) => resolveNewUser(context),
      },
    }),
    sveltekitCookies(getRequestEvent),
  ],
});
