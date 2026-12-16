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
