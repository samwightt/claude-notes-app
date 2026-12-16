import { redirect } from "@sveltejs/kit";
import type { Handle } from "@sveltejs/kit/hooks";
import { svelteKitHandler } from "better-auth/svelte-kit";
import { building } from "$app/env";
import { auth } from "./lib/server/auth";

const open = ["/login", "/setup", "/api/auth"];

export const handle: Handle = async ({ event, resolve }) => {
  const session = await auth.api.getSession({ headers: event.request.headers });
  event.locals.user = session?.user ?? null;
  if (!session && !open.some((p) => event.url.pathname.startsWith(p))) {
    redirect(303, "/login");
  }
  return svelteKitHandler({ event, resolve, auth, building });
};
