import * as v from "valibot";
import { actionCatalog } from "./catalog.js";

export const MAX_KEYS = 4;

const catalogIds = new Set(actionCatalog.map((action) => action.id));

export const isCatalogAction = (actionId: string) => catalogIds.has(actionId);

export function onlyCatalogShortcuts(overrides: Record<string, string[]>) {
  return Object.fromEntries(Object.entries(overrides).filter(([id]) => isCatalogAction(id)));
}

export const shortcutSchema = v.object({
  actionId: v.pipe(
    v.string(),
    v.regex(/^[a-z][a-z0-9.-]*$/),
    v.maxLength(64),
    v.check(isCatalogAction, "Unknown action"),
  ),
  keys: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(20))),
    v.maxLength(MAX_KEYS),
    v.check((keys) => new Set(keys).size === keys.length, "Keys must be different"),
  ),
});
