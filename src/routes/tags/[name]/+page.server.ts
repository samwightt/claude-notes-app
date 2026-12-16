import { error, fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { requireUser } from "#lib/server/authz.js";
import { db } from "#lib/server/db/index.js";
import { library } from "#lib/server/library/index.js";
import { addAliasSchema, removeAliasSchema } from "#lib/tags/alias-schemas.js";
import type { Actions, PageServerLoad } from "./$types";

async function ownedTag(locals: App.Locals, name: string) {
  const user = requireUser(locals.user);
  const lib = library(db, user.id);
  const found = await lib.tags.find(name);
  if (!found) error(404, "Tag not found");
  return { lib, ...found };
}

export const load: PageServerLoad = async ({ locals, params }) => {
  const { lib, tag } = await ownedTag(locals, params.name);
  if (tag.name !== params.name) redirect(308, `/tags/${encodeURIComponent(tag.name)}`);
  return {
    tag: { id: tag.id, name: tag.name, description: tag.description },
    aliases: await lib.tags.aliasesFor(tag.id),
    addAliasForm: await superValidate(valibot(addAliasSchema)),
  };
};

const reasons = {
  taken: "That name is already used by a tag or alias",
  empty: "Enter an alias",
  "not-found": "Tag not found",
} as const;

export const actions: Actions = {
  addAlias: async ({ request, locals, params }) => {
    const { lib, tag } = await ownedTag(locals, params.name);
    const form = await superValidate(request, valibot(addAliasSchema));
    if (!form.valid) return fail(400, { form });
    const result = await lib.tags.addAlias(tag.id, form.data.alias);
    if (!result.ok) return message(form, reasons[result.reason], { status: 409 });
    return message(form, "Added");
  },
  removeAlias: async ({ request, locals, params }) => {
    const { lib, tag } = await ownedTag(locals, params.name);
    const form = await superValidate(request, valibot(removeAliasSchema));
    if (!form.valid) return fail(400, { form });
    const owned = (await lib.tags.aliasesFor(tag.id)).some((a) => a.id === form.data.aliasId);
    if (!owned) error(404, "Alias not found");
    await lib.tags.removeAlias(form.data.aliasId);
    return message(form, "Removed");
  },
};
