import { error } from "@sveltejs/kit";
import type { Database } from "./db/types";

export type Actor = { id: string };
export type Viewer = Actor | null | undefined;

export type Resource =
  | { type: "item"; userId: string }
  | { type: "tag"; userId: string }
  | { type: "link"; userId: string }
  | { type: "invite"; userId: string };

const publicPaths = ["/login", "/setup", "/api/auth"];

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

export type Gate = "allow" | "unauthorized" | "login";

export function gate(actor: Viewer, pathname: string): Gate {
  if (actor || isPublicPath(pathname)) return "allow";
  return pathname.startsWith("/api/") ? "unauthorized" : "login";
}

export function requireUser(actor: Viewer, message?: string): Actor {
  if (!actor) error(401, message);
  return actor;
}

export const accountEntries = ["settings", "invites", "shortcuts", "sign-out"] as const;
export type AccountEntry = (typeof accountEntries)[number];

export function accountMenu(actor: Viewer): AccountEntry[] {
  return actor ? [...accountEntries] : [];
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
