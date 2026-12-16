import { error } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { authz, requireUser } from "../../lib/server/authz";
import { db } from "../../lib/server/db";
import {
  createInvite,
  findInvite,
  listInvites,
  revokeInvite,
} from "../../lib/server/auth/registration";

const signInMessage = "Sign in to manage invites.";

export const load: PageServerLoad = async ({ locals }) => {
  const user = requireUser(locals.user, signInMessage);
  const policy = authz(db);
  const owned = [];
  for (const { createdBy, ...invite } of await listInvites(await getAuthAdapter(), user.id)) {
    if (await policy.canView(user, { type: "invite", userId: createdBy })) owned.push(invite);
  }
  return { invites: owned };
};

export const actions: Actions = {
  create: async ({ locals, url }) => {
    const user = requireUser(locals.user, signInMessage);
    const { token, expiresAt } = await createInvite(await getAuthAdapter(), user.id);
    return { link: `${url.origin}/setup?invite=${token}`, expiresAt: expiresAt.toISOString() };
  },
  revoke: async ({ locals, request }) => {
    const user = requireUser(locals.user, signInMessage);
    const id = (await request.formData()).get("id");
    if (typeof id !== "string") error(400, "Missing invite");
    const adapter = await getAuthAdapter();
    const invite = await findInvite(adapter, id);
    const allowed =
      invite && (await authz(db).canDelete(user, { type: "invite", userId: invite.createdBy }));
    if (!allowed) error(404, "Invite not found");
    await revokeInvite(adapter, id);
    return { revoked: id };
  },
};
