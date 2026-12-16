import type { DBAdapter } from "better-auth";
import { sveltekitCookies } from "better-auth/svelte-kit";
import { getRequestEvent } from "$app/server";
import { getConfig } from "../config";
import { db } from "../db";
import { createAuth } from "./create-auth";

const config = getConfig();

export const auth = createAuth({
  db,
  baseURL: config.auth.origin,
  secret: config.auth.secret,
  rpID: config.auth.passkeyRpId,
  passwordAuth: config.auth.passwordAuth,
  clientIpHeader: config.auth.clientIpHeader,
  setupToken: config.auth.setupToken,
  plugins: [sveltekitCookies(getRequestEvent)],
});

export async function getAuthAdapter() {
  return (await auth.$context).adapter as unknown as DBAdapter;
}
