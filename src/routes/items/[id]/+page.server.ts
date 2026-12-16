import { error } from "@sveltejs/kit";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { library } from "../../../lib/server/library";
import { noteName } from "../../../lib/notes/excerpt";
import { linkHost } from "../../../lib/link-url";
import { PAGE_SIZE } from "../../../lib/grid/pagination";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params }) => {
  const { items, events } = library(db, requireUser(locals.user).id);
  const item = await items.find(params.id);
  if (
    (item?.kind !== "image" && item?.kind !== "note" && item?.kind !== "link") ||
    item.deletedAt
  ) {
    error(404, "Item not found");
  }
  const { newerId, olderId, index } = await items.neighbours(item.id);
  const boardPage = Math.floor(index / PAGE_SIZE) + 1;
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
      newerId,
      olderId,
      boardPage,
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
      newerId,
      olderId,
      boardPage,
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
    newerId,
    olderId,
    strip,
    boardPage,
  };
};
