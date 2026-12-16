export type DetailItem = {
  id: string;
  title: string | null;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  capturedAt: Date | null;
  fileLastModified: Date | null;
  createdAt: Date;
  latitude: number | null;
  longitude: number | null;
  cameraMake: string | null;
  cameraModel: string | null;
};

import type { HistoryEvent } from "../item-events";

export type DetailData = {
  item: DetailItem;
  events: HistoryEvent[];
  newerId: string | null;
  olderId: string | null;
  strip: string[];
  boardPage: number;
};
