import { error } from "@sveltejs/kit";
import { auth } from "../../lib/server/auth";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, request }) => {
  if (!locals.user) error(401, "Not signed in.");
  const rows = await auth.api.listPasskeys({ headers: request.headers });
  const passkeys = rows
    .map((row) => ({
      id: row.id,
      name: row.name ?? null,
      createdAt: row.createdAt ? new Date(row.createdAt).toISOString() : null,
      deviceType: row.deviceType,
      backedUp: row.backedUp,
    }))
    .sort((a, b) => (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return { passkeys };
};
