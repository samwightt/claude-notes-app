import { redirect } from "@sveltejs/kit";
import { requireUser } from "../lib/server/authz";
import { db } from "../lib/server/db";
import { library } from "../lib/server/library";
import { noteExcerpt, noteName } from "../lib/notes/excerpt";
import { PAGE_SIZE, pageCount, pageHref, parsePage } from "../lib/grid/pagination";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const { items } = library(db, requireUser(locals.user).id);
  const requested = parsePage(url.searchParams.get("page"));
  const { images, notes, total } = await items.countBoard();
  const pages = pageCount(total);
  if (requested > pages) redirect(303, pageHref(pages));
  const rows = await items.listBoard({ limit: PAGE_SIZE, offset: (requested - 1) * PAGE_SIZE });
  return {
    page: requested,
    pages,
    total,
    counts: { images, notes },
    items: rows.map((row) =>
      row.kind === "note"
        ? {
            id: row.id,
            kind: "note" as const,
            name: row.title ?? noteName(row.body),
            excerpt: noteExcerpt(row.body),
          }
        : { id: row.id, kind: "image" as const, name: row.title ?? row.originalName },
    ),
  };
};
