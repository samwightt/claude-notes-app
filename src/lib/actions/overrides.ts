import * as v from "valibot";
import { arrowAndVim, layers, type Layer } from "./registry.js";

export const MAX_KEYS = 4;

export const shortcutSchema = v.object({
  actionId: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9.-]*$/), v.maxLength(64)),
  keys: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(20))),
    v.maxLength(MAX_KEYS),
    v.check((keys) => new Set(keys).size === keys.length, "Keys must be different"),
  ),
});

export type Overrides = Record<string, string[]>;

export type KnownAction = { id: string; label: string; keys: string[]; layer: Layer };

const partners = new Map(
  Object.values(arrowAndVim).flatMap(([arrow, vim]) => [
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
        layers.indexOf(other.layer) === layers.indexOf(target.layer) &&
        effectiveKeys(other, overrides).some((key) => keys.includes(key)),
    ) ?? null
  );
}

const modifierKeys = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock", "Dead", "Process"]);

export function captureKey(event: KeyboardEvent) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return null;
  if (modifierKeys.has(event.key)) return null;
  return !event.shiftKey && event.key.length === 1 ? event.key.toLowerCase() : event.key;
}

export function keyLabel(key: string) {
  if (key === " ") return "Space";
  return key.replace(/^Arrow/, "") + (key.startsWith("Arrow") ? " arrow" : "");
}
