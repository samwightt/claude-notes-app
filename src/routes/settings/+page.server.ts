import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { auth, getAuthAdapter } from "../../lib/server/auth";
import { listSignInActivity } from "../../lib/server/auth/sign-in-activity";
import {
  assertDeviceLinkCapacity,
  DeviceLinkLimitError,
  issueDeviceLink,
  listDeviceLinks,
  revokeDeviceLink,
} from "../../lib/server/auth/device-links";
import { hasPassword } from "../../lib/server/auth/sign-in-methods";
import { getConfig } from "../../lib/server/config";
import { themeSchema } from "../../lib/theme";
import { shortcutSchema } from "../../lib/actions/shortcut-schema";
import { requireFreshSession, requireFullSession, requireUser } from "../../lib/server/authz";
import { db } from "../../lib/server/db";
import { library } from "../../lib/server/library";
import type { Actions, PageServerLoad } from "./$types";

async function usernameOf(userId: string) {
  const row = await (
    await getAuthAdapter()
  ).findOne<{ username: string | null }>({
    model: "user",
    where: [{ field: "id", value: userId }],
  });
  return row?.username ?? null;
}

export const load: PageServerLoad = async ({ locals, request }) => {
  const user = requireUser(locals.user);
  const rows = await auth.api.listPasskeys({ headers: request.headers });
  const passkeys = rows
    .map((row) => ({
      id: row.id,
      name: row.name ?? null,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      deviceType: row.deviceType,
      backedUp: row.backedUp,
    }))
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  const enabled = getConfig().auth.passwordAuth;
  const password = {
    enabled,
    username: enabled ? await usernameOf(user.id) : null,
    hasPassword: enabled && (await hasPassword(await getAuthAdapter(), user.id)),
  };
  return {
    password,
    themeForm: await superValidate({ theme: await locals.getTheme() }, valibot(themeSchema)),
    passkeys,
    deviceLinks: (await listDeviceLinks(db, user.id)).map((link) => ({
      id: link.id,
      createdAt: link.createdAt.toISOString(),
      expiresAt: link.expiresAt.toISOString(),
    })),
    activity: await listSignInActivity(db, user.id),
    usage: await library(db, user.id).usage(),
  };
};

export const actions: Actions = {
  signOutEverywhere: async ({ locals, request }) => {
    requireUser(locals.user);
    requireFullSession(locals.restricted);
    const includeCurrent = (await request.formData()).get("includeCurrent") === "on";
    if (includeCurrent) {
      await auth.api.revokeSessions({ headers: request.headers });
      redirect(303, "/login");
    }
    await auth.api.revokeOtherSessions({ headers: request.headers });
    return { signedOutElsewhere: true };
  },
  createDeviceLink: async ({ locals }) => {
    const user = requireUser(locals.user);
    requireFullSession(locals.restricted);
    requireFreshSession(locals.sessionCreatedAt);
    let created;
    try {
      await assertDeviceLinkCapacity(db, user.id, getConfig().limits.maxPendingDeviceLinks);
      created = await issueDeviceLink(db, user.id);
    } catch (e) {
      if (e instanceof DeviceLinkLimitError) return fail(429, { message: e.message });
      throw e;
    }
    const { token, expiresAt } = created;
    return {
      deviceLink: {
        url: `${getConfig().auth.origin}/device-link/${token}`,
        expiresAt: expiresAt.toISOString(),
      },
    };
  },
  revokeDeviceLink: async ({ locals, request }) => {
    const user = requireUser(locals.user);
    const id = (await request.formData()).get("id");
    if (typeof id !== "string" || !(await revokeDeviceLink(db, user.id, id))) {
      error(404, "Link not found");
    }
    return { revokedDeviceLink: id };
  },
  theme: async ({ request, locals }) => {
    const user = requireUser(locals.user);
    const form = await superValidate(request, valibot(themeSchema));
    if (!form.valid) return fail(400, { form });
    await library(db, user.id).settings.setTheme(form.data.theme);
    return message(form, "Saved");
  },
  shortcut: async ({ request, locals }) => {
    const user = requireUser(locals.user);
    const form = await superValidate(request, valibot(shortcutSchema));
    if (!form.valid) return fail(400, { form });
    const { shortcuts } = library(db, user.id);
    if (form.data.keys.length === 0) await shortcuts.reset(form.data.actionId);
    else await shortcuts.set(form.data.actionId, form.data.keys);
    return message(form, "Saved");
  },
  shortcutsReset: async ({ locals }) => {
    await library(db, requireUser(locals.user).id).shortcuts.resetAll();
    return { reset: true };
  },
};
