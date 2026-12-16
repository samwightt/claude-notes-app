import { error, fail } from "@sveltejs/kit";
import { message, superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { isBoardKind, library } from "../../../lib/server/library";
import { noteName } from "../../../lib/notes/excerpt";
import { linkHost } from "../../../lib/link-url";
import { PAGE_SIZE } from "../../../lib/grid/pagination";
import { addTagSchema, removeTagSchema } from "../../../lib/detail/tag-schemas";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params }) => {
  const { items, tags, events } = library(db, requireUser(locals.user).id);
  const item = await items.find(params.id);
  if (!item || !isBoardKind(item.kind) || item.deletedAt) error(404, "Item not found");
  const { newerId, olderId, index, total } = await items.neighbours(item.id);
  const position = { current: index + 1, total };
  const boardPage = Math.floor(index / PAGE_SIZE) + 1;
  const tagData = {
    tags: await tags.forItem(item.id),
    knownTags: (await tags.list()).map((tag) => tag.name),
    addTagForm: await superValidate(valibot(addTagSchema)),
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
      ...tagData,
      newerId,
      olderId,
      boardPage,
      position,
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
      ...tagData,
      newerId,
      olderId,
      boardPage,
      position,
    };
  }
  const strip = await items.imageStrip(item.id);
  const history = await events.list(item.id);
  return {
    kind: "image" as const,
    item: {
      id: item.id,
      title: item.title,
      originalName: item.originalName,
      mimeType: item.mimeType,
      sizeBytes: item.sizeBytes,
      capturedAt: item.capturedAt,
      fileLastModified: item.fileLastModified,
      createdAt: item.createdAt,
      latitude: item.latitude,
      longitude: item.longitude,
      cameraMake: item.cameraMake,
      cameraModel: item.cameraModel,
    },
    events: history.map(({ id, kind, source, message, createdAt }) => ({
      id,
      kind,
      source,
      message,
      createdAt,
    })),
    ...tagData,
    newerId,
    olderId,
    strip,
    boardPage,
    position,
  };
};

async function taggableLibrary(locals: App.Locals, id: string) {
  const user = requireUser(locals.user);
  const lib = library(db, user.id);
  const item = await lib.items.find(id);
  if (!item || !isBoardKind(item.kind) || item.deletedAt) error(404, "Item not found");
  return lib;
}

export const actions: Actions = {
  addTag: async ({ request, locals, params }) => {
    const { tags } = await taggableLibrary(locals, params.id);
    const form = await superValidate(request, valibot(addTagSchema));
    if (!form.valid) return fail(400, { form });
    await tags.addToItem(params.id, form.data.name);
    return message(form, "Added");
  },
  removeTag: async ({ request, locals, params }) => {
    const { tags } = await taggableLibrary(locals, params.id);
    const form = await superValidate(request, valibot(removeTagSchema));
    if (!form.valid) return fail(400, { form });
    await tags.removeFromItem(params.id, form.data.tagId);
    return message(form, "Removed");
  },
};
