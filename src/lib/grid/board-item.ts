import { ratioOf } from "./justify.js";
import { noteExcerpt, noteName, noteRest } from "../notes/excerpt.js";
import { toLinkTile, type LinkTileItem, type LinkTileRow } from "../links/tile.js";

export type GroupSummary = { count: number; coverId: string | null; coverFailed: boolean };

export type BoardItem =
  | {
      id: string;
      kind: "set";
      name: string;
      count: number;
      coverId: string | null;
      thumbnailFailed?: boolean;
      createdAt?: string;
    }
  | {
      id: string;
      kind: "image";
      name: string | null;
      thumbnailFailed?: boolean;
      createdAt?: string;
      ratio?: number;
    }
  | { id: string; kind: "note"; name: string; excerpt: string; createdAt?: string }
  | ({ kind: "link"; createdAt?: string } & LinkTileItem);

export type BoardRow = LinkTileRow & {
  kind: string;
  body: string | null;
  originalName: string | null;
  thumbnailError: string | null;
  createdAt?: Date;
  width?: number | null;
  height?: number | null;
};

export function toBoardItem(row: BoardRow, group?: GroupSummary): BoardItem {
  const createdAt = row.createdAt?.toISOString();
  if (row.kind === "set") {
    return {
      id: row.id,
      createdAt,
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
      createdAt,
      kind: "note",
      name: row.title ?? noteName(row.body),
      excerpt: noteExcerpt(row.title ? row.body : noteRest(row.body)),
    };
  }
  if (row.kind === "link") return { kind: "link", createdAt, ...toLinkTile(row) };
  return {
    id: row.id,
    createdAt,
    kind: "image",
    ratio: ratioOf(row.width, row.height),
    name: row.title ?? row.originalName,
    thumbnailFailed: !!row.thumbnailError,
  };
}
