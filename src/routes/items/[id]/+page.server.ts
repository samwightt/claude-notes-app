import { error } from "@sveltejs/kit";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { library } from "../../../lib/server/library";
import { PAGE_SIZE } from "../../../lib/grid/pagination";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async ({ locals, params }) => {
  const { items } = library(db, requireUser(locals.user).id);
  const item = await items.find(params.id);
  if (item?.kind !== "image" || item.deletedAt) error(404, "Image not found");
  const { newerId, olderId, index } = await items.imageNeighbours(item.id);
  return {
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
    newerId,
    olderId,
    boardPage: Math.floor(index / PAGE_SIZE) + 1,
  };
};
