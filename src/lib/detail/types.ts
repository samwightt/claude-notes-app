import type { SuperValidated } from "sveltekit-superforms";
import type { HistoryEvent } from "../item-events";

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
  groupId: string | null;
};

export type DetailTag = { id: string; name: string };

export type TagData = {
  tags: DetailTag[];
  knownTags: string[];
  addTagForm: SuperValidated<{ name: string }>;
};

export type DetailData = TagData & {
  item: DetailItem;
  events: HistoryEvent[];
  newerId: string | null;
  olderId: string | null;
  strip: string[];
  boardPage: number;
};

export type GroupDetailData = {
  kind: "group";
  group: { id: string; title: string | null; description: string | null };
  memberIds: string[];
  position: number;
  item: DetailItem | null;
};
