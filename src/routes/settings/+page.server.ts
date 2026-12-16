import { fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { themeSchema } from "../../lib/theme";
import { db } from "../../lib/server/db";
import { setTheme } from "../../lib/server/settings";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => ({
  themeForm: await superValidate({ theme: locals.theme }, valibot(themeSchema)),
});

export const actions: Actions = {
  theme: async ({ request, locals }) => {
    if (!locals.user) return fail(401);
    const form = await superValidate(request, valibot(themeSchema));
    if (!form.valid) return fail(400, { form });
    await setTheme(db, locals.user.id, form.data.theme);
    return message(form, "Saved");
  },
};
