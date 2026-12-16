import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { auth, getAuthAdapter } from "../../lib/server/auth";
import { hasPassword } from "../../lib/server/auth/sign-in-methods";
import { getConfig } from "../../lib/server/config";
import { themeSchema } from "../../lib/theme";
import { requireUser } from "../../lib/server/authz";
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
  if (!locals.user) error(401, "Not signed in.");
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
    username: enabled ? await usernameOf(locals.user.id) : null,
    hasPassword: enabled && (await hasPassword(await getAuthAdapter(), locals.user.id)),
  };
  return {
    password,
    themeForm: await superValidate({ theme: await locals.getTheme() }, valibot(themeSchema)),
    passkeys,
  };
};

export const actions: Actions = {
  theme: async ({ request, locals }) => {
    const user = requireUser(locals.user);
    const form = await superValidate(request, valibot(themeSchema));
    if (!form.valid) return fail(400, { form });
    await library(db, user.id).settings.setTheme(form.data.theme);
    return message(form, "Saved");
  },
};
