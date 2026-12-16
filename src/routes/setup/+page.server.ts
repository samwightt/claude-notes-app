import { redirect } from "@sveltejs/kit";
import type { PageServerLoad } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { getConfig } from "../../lib/server/config";
import { hasUsers, isSignupOpen } from "../../lib/server/auth/registration";

export const load: PageServerLoad = async ({ locals, url, setHeaders }) => {
  setHeaders({ "referrer-policy": "no-referrer" });
  if (locals.user) redirect(303, "/");
  const invite = url.searchParams.get("invite") ?? undefined;
  const adapter = await getAuthAdapter();
  const { passwordAuth, setupToken } = getConfig().auth;
  return {
    open: await isSignupOpen(adapter, invite),
    invite,
    passwordAuth,
    setupTokenRequired: Boolean(setupToken) && !(await hasUsers(adapter)),
  };
};
