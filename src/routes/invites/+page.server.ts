import { error } from "@sveltejs/kit";
import type { Actions } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { createInvite } from "../../lib/server/auth/registration";

export const actions: Actions = {
  default: async ({ locals, url }) => {
    if (!locals.user) error(401, "Sign in to invite someone.");
    const { token, expiresAt } = await createInvite(await getAuthAdapter(), locals.user.id);
    return { link: `${url.origin}/setup?invite=${token}`, expiresAt: expiresAt.toISOString() };
  },
};
