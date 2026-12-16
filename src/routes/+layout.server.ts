import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = async ({ locals }) => ({
  signedIn: locals.user !== null,
  theme: await locals.getTheme(),
});
