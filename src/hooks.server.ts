import { error, redirect } from "@sveltejs/kit";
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
  event.locals.sessionCreatedAt = session ? new Date(session.session.createdAt) : null;
  event.locals.restricted =
    (session?.session as { viaDeviceLink?: boolean } | undefined)?.viaDeviceLink === true;
  let theme: Promise<Theme> | undefined;
  event.locals.getTheme = () =>
    (theme ??= session
      ? library(db, session.user.id).settings.getTheme()
      : Promise.resolve(DEFAULT_THEME));
  const decision = gate(event.locals.user, event.url.pathname);
  if (decision === "unauthorized") error(401, "Not signed in.");
  if (decision === "login") redirect(303, "/login");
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
  return applySecurityHeaders(response, getConfig().auth.origin);
};
