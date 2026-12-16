import { error, redirect } from "@sveltejs/kit";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { building } from "$app/env";
import { DEFAULT_THEME, renderThemedHtml } from "./lib/theme";
import { getConfig } from "./lib/server/config";
import { auth } from "./lib/server/auth";
import { db } from "./lib/server/db";
import { getTheme } from "./lib/server/settings";

getConfig();

const open = ["/login", "/setup", "/api/auth/"];

export const handle: Handle = async ({ event, resolve }) => {
  const session = await auth.api.getSession({ headers: event.request.headers });
  event.locals.user = session?.user ?? null;
  event.locals.theme = session ? await getTheme(db, session.user.id) : DEFAULT_THEME;
  if (!session && !open.some((p) => event.url.pathname.startsWith(p))) {
    if (event.url.pathname.startsWith("/api/")) error(401, "Not signed in.");
    redirect(303, "/login");
  }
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
