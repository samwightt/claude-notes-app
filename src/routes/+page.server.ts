import { redirect } from "@sveltejs/kit";
import { requireUser } from "../lib/server/authz";
import { db } from "../lib/server/db";
import { library } from "../lib/server/library";
import { PAGE_SIZE, pageCount, pageHref, parsePage } from "../lib/grid/pagination";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const { items } = library(db, requireUser(locals.user).id);
  const requested = parsePage(url.searchParams.get("page"));
  const total = await items.countImages();
  const pages = pageCount(total);
  if (requested > pages) redirect(303, pageHref(pages));
  const rows = await items.listImages({ limit: PAGE_SIZE, offset: (requested - 1) * PAGE_SIZE });
  return {
    page: requested,
    pages,
    total,
    images: rows.map((row) => ({ id: row.id, name: row.title ?? row.originalName })),
  };
};
