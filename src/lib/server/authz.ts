import { error } from "@sveltejs/kit";
import { FRESH_SESSION_MS } from "./auth/fresh-session";
import type { Database } from "./db/types";

export type Actor = { id: string };
export type Viewer = Actor | null | undefined;

export type Resource =
  | { type: "item"; userId: string }
  | { type: "tag"; userId: string }
  | { type: "link"; userId: string }
  | { type: "invite"; userId: string };

const publicPaths = [
  "/login",
  "/setup",
  "/device-link",
  "/api/auth",
  "/manifest.webmanifest",
  "/icons",
];

export function isPublicPath(pathname: string) {
  return publicPaths.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export function canSignUp({
  usersExist,
  hasUsableInvite,
}: {
  usersExist: boolean;
  hasUsableInvite: boolean;
}) {
  return !usersExist || hasUsableInvite;
}

export const restrictedSessionMessage =
  "Sign in with a passkey to do that. This session came from a one-time link.";

/** Sign-in endpoints a session created from a one-time device link may not call. */
export const restrictedSessionPaths = [
  "/passkey/delete-passkey",
  "/passkey/update-passkey",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/magpie/password/set",
  "/magpie/password/remove",
] as const;

export const staleSessionMessage = "Sign in again to do that.";

export function requireFreshSession(createdAt: Date | null | undefined, now = Date.now()) {
  if (!createdAt || now - createdAt.getTime() > FRESH_SESSION_MS) error(403, staleSessionMessage);
}

export function requireFullSession(restricted: boolean | undefined) {
  if (restricted) error(403, restrictedSessionMessage);
}

export type Gate = "allow" | "unauthorized" | "login";

export function gate(actor: Viewer, pathname: string): Gate {
  if (actor || isPublicPath(pathname)) return "allow";
  return pathname.startsWith("/api/") ? "unauthorized" : "login";
}

export function requireUser(actor: Viewer, message?: string): Actor {
  if (!actor) error(401, message);
  return actor;
}

// Rules take `db` so a grants table can be read here later without touching callers.
export function authz(_db: Database) {
  const owns = (actor: Viewer, resource: Resource) =>
    Boolean(actor) && actor!.id === resource.userId;
  return {
    async canView(actor: Viewer, resource: Resource) {
      return owns(actor, resource);
    },
    async canEdit(actor: Viewer, resource: Resource) {
      return owns(actor, resource);
    },
    async canDelete(actor: Viewer, resource: Resource) {
      return owns(actor, resource);
    },
  };
}

export type Authz = ReturnType<typeof authz>;
