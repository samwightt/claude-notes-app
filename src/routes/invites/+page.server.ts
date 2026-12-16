import type { Actions } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { requireUser } from "../../lib/server/authz";
import { createInvite } from "../../lib/server/auth/registration";

export const actions: Actions = {
  default: async ({ locals, url }) => {
    const user = requireUser(locals.user, "Sign in to invite someone.");
    const { token, expiresAt } = await createInvite(await getAuthAdapter(), user.id);
    return { link: `${url.origin}/setup?invite=${token}`, expiresAt: expiresAt.toISOString() };
  },
};
