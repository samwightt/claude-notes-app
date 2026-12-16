import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { requireUser } from "../lib/server/authz";
import { db } from "../lib/server/db";
import { library } from "../lib/server/library";
import { noteExcerpt, noteName, noteRest } from "../lib/notes/excerpt";
import { createLink } from "../lib/server/link-items";
import { addLinkSchema, linkHost, linkSavedMessage } from "../lib/link-url";
import { parseTagFilter } from "../lib/grid/tag-filter";
import { parseDateFilter } from "../lib/grid/date-filter";
import { PAGE_SIZE, pageCount, pageHref, parsePage } from "../lib/grid/pagination";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const user = requireUser(locals.user);
  const { items, tags, settings } = library(db, user.id);
  const requested = parsePage(url.searchParams.get("page"));
  const filter = parseDateFilter(url.searchParams);
  const tag = parseTagFilter(url.searchParams);
  const { images, notes, links, total } = await items.countBoard(filter, tag);
  const pages = pageCount(total);
  if (requested > pages) redirect(303, pageHref(pages, url.searchParams));
  const rows = await items.listBoard({
    limit: PAGE_SIZE,
    offset: (requested - 1) * PAGE_SIZE,
    filter,
    tag,
  });
  return {
    boardView: await settings.getBoardView(),
    tag,
    tags: await tags.listWithCounts(),
    query: new URLSearchParams([...url.searchParams].filter(([key]) => key !== "page")).toString(),
    page: requested,
    pages,
    total,
    counts: { images, notes, links },
    items: rows.map((row) => {
      if (row.kind === "note") {
        return {
          id: row.id,
          createdAt: row.createdAt.toISOString(),
          kind: "note" as const,
          name: row.title ?? noteName(row.body),
          excerpt: noteExcerpt(row.title ? row.body : noteRest(row.body)),
        };
      }
      if (row.kind === "link") {
        const url = row.url ?? "";
        return {
          id: row.id,
          createdAt: row.createdAt.toISOString(),
          kind: "link" as const,
          url,
          host: linkHost(url),
          title: row.title,
          siteName: row.siteName,
          status: row.fetchStatus ?? ("pending" as const),
          hasImage: !!row.imageKey,
          hasFavicon: !!row.faviconKey,
        };
      }
      return {
        id: row.id,
        createdAt: row.createdAt.toISOString(),
        kind: "image" as const,
        name: row.title ?? row.originalName,
        thumbnailFailed: !!row.thumbnailError,
      };
    }),
    addLinkForm: await superValidate(valibot(addLinkSchema)),
  };
};

export const actions: Actions = {
  addLink: async ({ request, locals }) => {
    const user = requireUser(locals.user);
    const form = await superValidate(request, valibot(addLinkSchema));
    if (!form.valid) return fail(400, { form });
    const { queued } = await createLink(db, user.id, form.data.url);
    return message(form, linkSavedMessage(queued));
  },
};
