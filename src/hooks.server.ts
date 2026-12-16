import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { building } from "$app/env";
import { DEFAULT_THEME, renderThemedHtml, type Theme } from "./lib/theme";
import { getConfig } from "./lib/server/config";
import { auth } from "./lib/server/auth";
import { gate } from "./lib/server/authz";
import { db } from "./lib/server/db";
import { library } from "./lib/server/library";
import { applySecurityHeaders } from "./lib/server/security-headers";

getConfig();

export const handle: Handle = async ({ event, resolve }) => {
  const session = await auth.api.getSession({ headers: event.request.headers });
  event.locals.user = session?.user ?? null;
  let theme: Promise<Theme> | undefined;
  event.locals.getTheme = () =>
    (theme ??= session
      ? library(db, session.user.id).settings.getTheme()
      : Promise.resolve(DEFAULT_THEME));
  const decision = gate(event.locals.user, event.url.pathname);
  const origin = getConfig().auth.origin;
  if (decision === "unauthorized") {
    return applySecurityHeaders(
      Response.json({ message: "Not signed in." }, { status: 401 }),
      origin,
    );
  }
  if (decision === "login") {
    return applySecurityHeaders(
      new Response(null, { status: 303, headers: { location: "/login" } }),
      origin,
    );
  }
  const response = await svelteKitHandler({
    event,
    resolve: (e) =>
      resolve(e, {
        transformPageChunk: async ({ html }) =>
          renderThemedHtml(html, await event.locals.getTheme()),
      }),
    auth,
    building,
  });
  return applySecurityHeaders(response, origin);
};
