import { db } from "../../lib/server/db";
import { requireUser } from "../../lib/server/authz";
import { library } from "../../lib/server/library";
import { linkHost } from "../../lib/link-url";
import { noteExcerpt, noteName } from "../../lib/notes/excerpt";
import { daysRemaining } from "../../lib/trash/retention";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals }) => {
  const rows = await library(db, requireUser(locals.user).id).items.listTrashed();
  const now = new Date();
  return {
    items: rows.map((row) => ({
      id: row.id,
      kind: row.kind === "note" || row.kind === "link" ? row.kind : ("image" as const),
      name:
        row.title ??
        (row.kind === "note"
          ? noteName(row.body)
          : row.kind === "link"
            ? linkHost(row.url!)
            : row.originalName),
      excerpt:
        row.kind === "note"
          ? noteExcerpt(row.body)
          : row.kind === "link"
            ? (row.title ?? linkHost(row.url!))
            : null,
      daysLeft: daysRemaining(row.deletedAt!, now),
    })),
  };
};
