import type { DBAdapter } from "better-auth";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { getRequestEvent } from "$app/server";
import { db } from "../db";
import { createAuth } from "./create-auth";

export const auth = createAuth({
  db,
  baseURL: process.env.ORIGIN,
  secret: process.env.BETTER_AUTH_SECRET,
  rpID: process.env.PASSKEY_RP_ID,
  plugins: [sveltekitCookies(getRequestEvent)],
});

export async function getAuthAdapter() {
  return (await auth.$context).adapter as unknown as DBAdapter;
}
