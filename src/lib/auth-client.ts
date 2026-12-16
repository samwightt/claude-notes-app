import { createAuthClient } from "better-auth/svelte";
import { passkeyClient } from "@better-auth/passkey/client";

import { inviteHeader } from "./auth-context";
import { createPasswordClients } from "./password-client";

let inviteToken: string | undefined;

export function setInviteToken(token: string | undefined) {
  inviteToken = token;
}

export function inviteFetch(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  if (!inviteToken) return fetch(input, init);
  const headers = new Headers(init?.headers);
  headers.set(inviteHeader, inviteToken);
  return fetch(input, { ...init, headers });
}

export const authClient = createAuthClient({
  plugins: [passkeyClient()],
  fetchOptions: { customFetchImpl: inviteFetch },
});

export const passwordClients = createPasswordClients(
  (path, init) => authClient.$fetch(path, init) as never,
);
