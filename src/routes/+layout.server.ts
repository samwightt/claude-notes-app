import { db } from "../lib/server/db";
import { library } from "../lib/server/library";
import { accountMenu } from "../lib/server/authz";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => ({
  signedIn: locals.user !== null,
  account: locals.user ? { name: locals.user.name, entries: accountMenu(locals.user) } : null,
  theme: await locals.getTheme(),
  shortcuts: locals.user ? await library(db, locals.user.id).shortcuts.list() : {},
});
