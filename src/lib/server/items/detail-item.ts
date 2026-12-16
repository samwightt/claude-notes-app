import type { items } from "../db/schema";
import type { DetailItem } from "../../detail/types";

export function toDetailItem(item: typeof items.$inferSelect): DetailItem {
  return {
    id: item.id,
    title: item.title,
    description: item.body,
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
    groupId: item.groupId,
  };
}
