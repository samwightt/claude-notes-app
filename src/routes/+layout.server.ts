import { db } from "../lib/server/db";
import { library } from "../lib/server/library";
import { onlyCatalogShortcuts } from "../lib/actions/shortcut-schema";
import { accountEntries } from "../lib/layout/account-entries";
import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => ({
  signedIn: locals.user !== null,
  account: locals.user ? { name: locals.user.name, entries: [...accountEntries] } : null,
  theme: await locals.getTheme(),
  shortcuts: locals.user
    ? onlyCatalogShortcuts(await library(db, locals.user.id).shortcuts.list())
    : {},
});
