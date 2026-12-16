import { error, redirect } from "@sveltejs/kit";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { building } from "$app/env";
import { DEFAULT_THEME, renderThemedHtml } from "./lib/theme";
import { getConfig } from "./lib/server/config";
import { auth } from "./lib/server/auth";
import { gate } from "./lib/server/authz";
import { db } from "./lib/server/db";
import { getTheme } from "./lib/server/settings";

getConfig();

export const handle: Handle = async ({ event, resolve }) => {
  const session = await auth.api.getSession({ headers: event.request.headers });
  event.locals.user = session?.user ?? null;
  event.locals.theme = session ? await getTheme(db, session.user.id) : DEFAULT_THEME;
  const decision = gate(event.locals.user, event.url.pathname);
  if (decision === "unauthorized") error(401, "Not signed in.");
  if (decision === "login") redirect(303, "/login");
  return svelteKitHandler({
    event,
    resolve: (e) =>
      resolve(e, {
        transformPageChunk: ({ html }) => renderThemedHtml(html, event.locals.theme),
      }),
    auth,
    building,
  });
};
