import { fail, redirect } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { requireUser } from "../lib/server/authz";
import { db } from "../lib/server/db";
import { library, searchTerms } from "../lib/server/library";
import { toBoardItem } from "../lib/grid/board-item";
import { QuotaError } from "#lib/server/quota.js";
import { createLink } from "../lib/server/link-items";
import { addLinkSchema, linkSavedMessage } from "../lib/link-url";
import { parseTagFilter } from "../lib/grid/tag-filter";
import { parseDateFilter } from "../lib/grid/date-filter";
import { PAGE_SIZE, pageCount, pageHref, parsePage } from "../lib/grid/pagination";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, url }) => {
  const user = requireUser(locals.user);
  const { items, tags, settings } = library(db, user.id);
  const requested = parsePage(url.searchParams.get("page"));
  const filter = parseDateFilter(url.searchParams);
  const requestedTag = parseTagFilter(url.searchParams);
  const tag = requestedTag ? await tags.resolveName(requestedTag) : null;
  const search = (url.searchParams.get("q") ?? "").trim();
  const searching = searchTerms(search).length > 0;
  const offset = (requested - 1) * PAGE_SIZE;
  let counts = { images: 0, notes: 0, links: 0, groups: 0 };
  let total: number;
  let rows;
  if (searching) {
    const found = await items.search(search, { limit: PAGE_SIZE, offset });
    total = found.total;
    rows = found.items;
  } else {
    const { total: boardTotal, ...boardCounts } = await items.countBoard(filter, tag);
    total = boardTotal;
    counts = boardCounts;
  }
  const pages = pageCount(total);
  if (requested > pages) redirect(303, pageHref(pages, url.searchParams));
  rows ??= await items.listBoard({ limit: PAGE_SIZE, offset, filter, tag });
  const summaries = await items.groupSummaries(
    rows.filter((row) => row.kind === "set").map((row) => row.id),
  );
  return {
    boardView: await settings.getBoardView(),
    tag,
    search: searching ? search : "",
    tags: await tags.listWithCounts(),
    suggestions: await tags.suggestions(),
    query: new URLSearchParams([...url.searchParams].filter(([key]) => key !== "page")).toString(),
    density: await library(db, requireUser(locals.user).id).settings.getDensity(),
    page: requested,
    pages,
    total,
    counts,
    items: rows.map((row) => toBoardItem(row, summaries.get(row.id))),
    addLinkForm: await superValidate(valibot(addLinkSchema)),
  };
};

export const actions: Actions = {
  addLink: async ({ request, locals }) => {
    const user = requireUser(locals.user);
    const form = await superValidate(request, valibot(addLinkSchema));
    if (!form.valid) return fail(400, { form });
    try {
      const { queued } = await createLink(db, user.id, form.data.url);
      return message(form, linkSavedMessage(queued));
    } catch (e) {
      if (e instanceof QuotaError) return message(form, e.message, { status: e.status });
      throw e;
    }
  },
};
