import { noteExcerpt, noteName, noteRest } from "../notes/excerpt.js";
import { toLinkTile, type LinkTileItem, type LinkTileRow } from "../links/tile.js";

export type GroupCell = { count: number; coverId: string | null; coverFailed: boolean };

export type BoardItem =
  | {
      id: string;
      kind: "set";
      name: string;
      count: number;
      coverId: string | null;
      thumbnailFailed?: boolean;
    }
  | { id: string; kind: "image"; name: string | null; thumbnailFailed?: boolean }
  | { id: string; kind: "note"; name: string; excerpt: string }
  | ({ kind: "link" } & LinkTileItem);

export type BoardRow = LinkTileRow & {
  kind: string;
  body: string | null;
  originalName: string | null;
  thumbnailError: string | null;
};

export function toBoardItem(row: BoardRow, group?: GroupCell): BoardItem {
  if (row.kind === "set") {
    return {
      id: row.id,
      kind: "set",
      name: row.title ?? "Group",
      count: group?.count ?? 0,
      coverId: group?.coverId ?? null,
      thumbnailFailed: group?.coverFailed ?? false,
    };
  }
  if (row.kind === "note") {
    return {
      id: row.id,
      kind: "note",
      name: row.title ?? noteName(row.body),
      excerpt: noteExcerpt(row.title ? row.body : noteRest(row.body)),
    };
  }
  if (row.kind === "link") return { kind: "link", ...toLinkTile(row) };
  return {
    id: row.id,
    kind: "image",
    name: row.title ?? row.originalName,
    thumbnailFailed: !!row.thumbnailError,
  };
}
