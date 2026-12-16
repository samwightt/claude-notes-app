import { keyPairs, layers } from "./keys.js";
import type { Registry } from "./registry.js";

export type Overrides = Record<string, string[]>;

export type KnownAction = ReturnType<Registry["known"]>[number];

const partners = new Map(
  keyPairs.flatMap(([arrow, vim]) => [
    [arrow, vim],
    [vim, arrow],
  ]),
);

export function completePair(keys: string[]) {
  const result = [...keys];
  for (const key of keys) {
    const partner = partners.get(key);
    if (partner && !result.includes(partner)) result.push(partner);
  }
  return result;
}

export function effectiveKeys(action: KnownAction, overrides: Overrides) {
  return overrides[action.id] ?? action.keys;
}

const pageScopes: Record<string, string> = {
  grid: "board",
  note: "board",
  link: "board",
  detail: "detail",
  filmstrip: "detail",
  related: "detail",
  group: "detail",
  tags: "detail",
  trash: "trash",
  invites: "invites",
  settings: "settings",
  "name-form": "settings",
};

const detailActions = new Set([
  "note.edit",
  "note.finish-edit",
  "note.trash",
  "link.refetch",
  "link.trash",
  "link.open",
  "link.copy",
]);

const boardActions = new Set(["upload.choose", "upload.retry"]);

export function pageOf(id: string) {
  if (detailActions.has(id)) return "detail";
  if (boardActions.has(id)) return "board";
  return pageScopes[id.split(".")[0]] ?? "global";
}

function coexist(a: string, b: string) {
  const [pa, pb] = [pageOf(a), pageOf(b)];
  return pa === "global" || pb === "global" || pa === pb;
}

export function findConflict(
  actions: KnownAction[],
  overrides: Overrides,
  actionId: string,
  keys: string[],
) {
  const target = actions.find((action) => action.id === actionId);
  if (!target) return null;
  return (
    actions.find(
      (other) =>
        other.id !== actionId &&
        coexist(other.id, actionId) &&
        layers.indexOf(other.layer) === layers.indexOf(target.layer) &&
        effectiveKeys(other, overrides).some((key) => keys.includes(key)),
    ) ?? null
  );
}
