import { createAuthClient } from "better-auth/svelte";
import { passkeyClient } from "@better-auth/passkey/client";

import { inviteHeader, setupTokenHeader } from "./auth-context";
import { deviceLinkPaths } from "./device-link-paths";
import { createPasswordClients } from "./password-client";

let inviteToken: string | undefined;
let setupToken: string | undefined;

export function setSetupToken(token: string | undefined) {
  setupToken = token?.trim() || undefined;
}

export function setInviteToken(token: string | undefined) {
  inviteToken = token;
}

export function inviteFetch(input: Parameters<typeof fetch>[0], init?: RequestInit) {
  if (!inviteToken && !setupToken) return fetch(input, init);
  const headers = new Headers(init?.headers);
  if (inviteToken) headers.set(inviteHeader, inviteToken);
  if (setupToken) headers.set(setupTokenHeader, setupToken);
  return fetch(input, { ...init, headers });
}

export const authClient = createAuthClient({
  plugins: [passkeyClient()],
  fetchOptions: { customFetchImpl: inviteFetch },
});

export const passwordClients = createPasswordClients(
  (path, init) => authClient.$fetch(path, init) as never,
);

export type DeviceLinkClient = {
  redeem: (token: string) => Promise<{ error?: { message?: string } | null } | null | undefined>;
};

export const deviceLinkClient: DeviceLinkClient = {
  redeem: (token) =>
    authClient.$fetch(deviceLinkPaths.redeem, { method: "POST", body: { token } }) as never,
};
