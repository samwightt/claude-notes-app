import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { loadGroupView } from "../../../lib/server/group-view";
import { toDetailItem } from "../../../lib/server/items/detail-item";
import { isLibraryKind, library } from "../../../lib/server/library";
import { assertCanUseTag, onQuotaError } from "#lib/server/quota.js";
import { noteName } from "../../../lib/notes/excerpt";
import { linkHost } from "../../../lib/link-url";
import { PAGE_SIZE } from "../../../lib/grid/pagination";
import { addTagSchema, removeTagSchema } from "../../../lib/detail/tag-schemas";
import type { Actions, PageServerLoad } from "./$types";

async function historyFor(events: ReturnType<typeof library>["events"], itemId: string) {
  const history = await events.list(itemId);
  return history.map(({ id, kind, source, message, createdAt }) => ({
    id,
    kind,
    source,
    message,
    createdAt,
  }));
}

export const load: PageServerLoad = async ({ locals, params, url }) => {
  const user = requireUser(locals.user);
  const { items, tags, events } = library(db, user.id);
  const item = await items.find(params.id);
  if (item?.kind === "set") {
    const group = await loadGroupView(db, user.id, item.id, url.searchParams.get("n"));
    if (!group) error(404, "Item not found");
    const current = group.item?.id;
    return {
      ...group,
      tags: current ? await tags.forItem(current) : [],
      knownTags: await tags.suggestions(),
      addTagForm: await superValidate(valibot(addTagSchema)),
      events: current ? await historyFor(events, current) : [],
    };
  }
  if (!item || !isLibraryKind(item.kind) || item.deletedAt) error(404, "Item not found");
  const { newerId, olderId, index, total } = await items.neighbours(item.id);
  const boardPage = Math.floor(index / PAGE_SIZE) + 1;
  const shared = {
    tags: await tags.forItem(item.id),
    knownTags: await tags.suggestions(),
    addTagForm: await superValidate(valibot(addTagSchema)),
    newerId,
    olderId,
    boardPage,
    position: { current: index + 1, total },
  };
  if (item.kind === "link") {
    return {
      kind: "link" as const,
      link: {
        id: item.id,
        url: item.url!,
        host: linkHost(item.url!),
        title: item.title,
        description: item.body,
        siteName: item.siteName,
        status: item.fetchStatus!,
        fetchError: item.fetchError,
        hasImage: Boolean(item.imageKey),
        hasFavicon: Boolean(item.faviconKey),
        createdAt: item.createdAt,
        fetchedAt: item.fetchedAt,
      },
      ...shared,
    };
  }
  if (item.kind === "note") {
    return {
      kind: "note" as const,
      note: {
        id: item.id,
        name: item.title ?? noteName(item.body),
        body: item.body ?? "",
        createdAt: item.createdAt,
      },
      ...shared,
    };
  }
  const strip = await items.imageStrip(item.id);
  return {
    kind: "image" as const,
    item: toDetailItem(item),
    events: await historyFor(events, item.id),
    ...shared,
    strip,
  };
};

async function taggableItem(locals: App.Locals, id: string, url: URL) {
  const user = requireUser(locals.user);
  const lib = library(db, user.id);
  const item = await lib.items.find(id);
  if (item?.kind === "set") {
    const view = await loadGroupView(db, user.id, item.id, url.searchParams.get("n"));
    if (!view?.item) error(404, "Item not found");
    return { lib, itemId: view.item.id };
  }
  if (!item || !isLibraryKind(item.kind) || item.deletedAt) error(404, "Item not found");
  return { lib, itemId: item.id };
}

export const actions: Actions = {
  addTag: async ({ request, locals, params, url }) => {
    const { lib, itemId } = await taggableItem(locals, params.id, url);
    const form = await superValidate(request, valibot(addTagSchema));
    if (!form.valid) return fail(400, { form });
    const refused = await onQuotaError(
      async () => void (await assertCanUseTag(db, locals.user!.id, form.data.name)),
      (e) => message(form, e.message, { status: e.status }),
    );
    if (refused) return refused;
    await lib.tags.addToItem(itemId, form.data.name);
    return message(form, "Added");
  },
  removeTag: async ({ request, locals, params, url }) => {
    const { lib, itemId } = await taggableItem(locals, params.id, url);
    const form = await superValidate(request, valibot(removeTagSchema));
    if (!form.valid) return fail(400, { form });
    await lib.tags.removeFromItem(itemId, form.data.tagId);
    return message(form, "Removed");
  },
};
