import { error } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { requireUser } from "../../lib/server/authz";
import { createInvite, listInvites, revokeInvite } from "../../lib/server/auth/registration";

export const load: PageServerLoad = async ({ locals }) => {
  const user = requireUser(locals.user, "Sign in to manage invites.");
  return { invites: await listInvites(await getAuthAdapter(), user.id) };
};

export const actions: Actions = {
  default: async ({ locals, url }) => {
    const user = requireUser(locals.user, "Sign in to invite someone.");
    const { token, expiresAt } = await createInvite(await getAuthAdapter(), user.id);
    return { link: `${url.origin}/setup?invite=${token}`, expiresAt: expiresAt.toISOString() };
  },
  revoke: async ({ locals, request }) => {
    const user = requireUser(locals.user, "Sign in to manage invites.");
    const id = (await request.formData()).get("id");
    if (typeof id !== "string") error(400, "Missing invite");
    const result = await revokeInvite(await getAuthAdapter(), user.id, id);
    if (result === "missing") error(404, "Invite not found");
    return { revoked: id };
  },
};
