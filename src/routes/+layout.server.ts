import type { LayoutServerLoad } from "./$types";

export const load: LayoutServerLoad = ({ locals }) => ({
  signedIn: locals.user !== null,
  theme: locals.theme,
});
