import { error, fail } from "@sveltejs/kit";
import type { Actions, PageServerLoad } from "./$types";
import { getAuthAdapter } from "../../lib/server/auth";
import { authz, requireFullSession, requireUser } from "../../lib/server/authz";
import { db } from "../../lib/server/db";
import { getConfig } from "../../lib/server/config";
import {
  createInvite,
  assertInviteCapacity,
  InviteLimitError,
  findInvite,
  listInvites,
  revokeInvite,
} from "../../lib/server/auth/registration";

const signInMessage = "Sign in to manage invites.";

export const load: PageServerLoad = async ({ locals }) => {
  const user = requireUser(locals.user, signInMessage);
  return { invites: await listInvites(await getAuthAdapter(), user.id) };
};

export const actions: Actions = {
  create: async ({ locals, url }) => {
    const user = requireUser(locals.user, signInMessage);
    requireFullSession(locals.restricted);
    let created: Awaited<ReturnType<typeof createInvite>>;
    try {
      const adapter = await getAuthAdapter();
      await assertInviteCapacity(adapter, user.id, getConfig().limits.maxPendingInvites);
      created = await createInvite(adapter, user.id);
    } catch (e) {
      if (e instanceof InviteLimitError) return fail(429, { message: e.message });
      throw e;
    }
    const { token, expiresAt } = created;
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
