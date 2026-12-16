import { linkHost } from "../link-url.js";

export type LinkTileItem = {
  id: string;
  url: string;
  host: string;
  title: string | null;
  siteName: string | null;
  status: "pending" | "ready" | "failed";
  hasImage: boolean;
  hasFavicon: boolean;
};

export type LinkTileRow = {
  id: string;
  url: string | null;
  title: string | null;
  siteName: string | null;
  fetchStatus: LinkTileItem["status"] | null;
  imageKey: string | null;
  faviconKey: string | null;
};

export function toLinkTile(row: LinkTileRow): LinkTileItem {
  const url = row.url ?? "";
  return {
    id: row.id,
    url,
    host: linkHost(url),
    title: row.title,
    siteName: row.siteName,
    status: row.fetchStatus ?? "pending",
    hasImage: !!row.imageKey,
    hasFavicon: !!row.faviconKey,
  };
}
