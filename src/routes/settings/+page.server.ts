import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { auth } from "../../lib/server/auth";
import { themeSchema } from "../../lib/theme";
import { db } from "../../lib/server/db";
import { setTheme } from "../../lib/server/settings";
import type { Actions, PageServerLoad } from "./$types";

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
  return {
    themeForm: await superValidate({ theme: locals.theme }, valibot(themeSchema)),
    passkeys,
  };
};

export const actions: Actions = {
  theme: async ({ request, locals }) => {
    if (!locals.user) return fail(401);
    const form = await superValidate(request, valibot(themeSchema));
    if (!form.valid) return fail(400, { form });
    await setTheme(db, locals.user.id, form.data.theme);
    return message(form, "Saved");
  },
};
