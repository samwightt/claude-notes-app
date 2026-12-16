import { sendJson } from "#lib/http/send-json.js";
import type { DetailPosition, TagData } from "#lib/detail/types.js";

export type LinkDetailItem = {
  id: string;
  url: string;
  host: string;
  title: string | null;
  description: string | null;
  siteName: string | null;
  status: "pending" | "ready" | "failed";
  fetchError: string | null;
  hasImage: boolean;
  hasFavicon: boolean;
  createdAt: Date;
  fetchedAt: Date | null;
};

export type LinkDetailData = TagData & {
  link: LinkDetailItem;
  newerId: string | null;
  olderId: string | null;
  boardPage: number;
  position: DetailPosition;
};

export async function saveLinkText(id: string, text: { title: string; description: string }) {
  return (await sendJson(`/api/links/${id}`, { method: "PATCH", body: text })).ok;
}

export async function requestLinkRefetch(id: string) {
  return (await sendJson(`/items/${id}/refetch`, { method: "POST" })).ok;
}
