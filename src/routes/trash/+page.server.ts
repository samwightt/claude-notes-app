import { db } from "../../lib/server/db";
import { requireUser } from "../../lib/server/authz";
import { library } from "../../lib/server/library";
import { noteExcerpt, noteName } from "../../lib/notes/excerpt";
import { daysRemaining } from "../../lib/trash/retention";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const rows = await library(db, requireUser(locals.user).id).items.listTrashed();
  const now = new Date();
  return {
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind === "note" ? ("note" as const) : ("image" as const),
      name: row.title ?? (row.kind === "note" ? noteName(row.body) : row.originalName),
      excerpt: row.kind === "note" ? noteExcerpt(row.body) : null,
      daysLeft: daysRemaining(row.deletedAt!, now),
    })),
  };
};
