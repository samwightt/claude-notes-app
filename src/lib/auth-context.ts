export const inviteHeader = "x-magpie-invite";
export const setupTokenHeader = "x-magpie-setup-token";

export type RegistrationContext = { name: string };

export function withoutInvite(url: URL) {
  if (!url.searchParams.has("invite")) return null;
  const clean = new URL(url);
  clean.searchParams.delete("invite");
  return clean.pathname + clean.search + clean.hash;
}

export function encodeContext(context: RegistrationContext) {
  return JSON.stringify(context);
}
