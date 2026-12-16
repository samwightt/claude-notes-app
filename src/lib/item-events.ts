export const itemEventKinds = [
  "uploaded",
  "thumbnail_made",
  "thumbnail_failed",
  "ocr_done",
  "ocr_failed",
  "added_to_group",
  "tag_added",
] as const;
export type ItemEventKind = (typeof itemEventKinds)[number];

export type HistoryEvent = {
  id: string;
  kind: ItemEventKind;
  source: string;
  message: string | null;
  createdAt: Date;
};

export const USER_SOURCE = "user";

export const itemEventLabels: Record<ItemEventKind, string> = {
  uploaded: "Uploaded",
  thumbnail_made: "Thumbnail made",
  thumbnail_failed: "Thumbnail failed",
  ocr_done: "Text recognized",
  ocr_failed: "Text recognition failed",
  added_to_group: "Added to a group",
  tag_added: "Tag added",
};

export function isFailureEvent(kind: ItemEventKind) {
  return kind.endsWith("_failed");
}

export function sourceLabel(source: string) {
  return source === USER_SOURCE ? "You" : source;
}
