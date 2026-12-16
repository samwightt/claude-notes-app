import { keyName } from "./key-names.js";
import type { Registry } from "./registry.js";

export function hintFor(registry: Registry, id: string) {
  const action = registry.find(id);
  if (!action) return undefined;
  return `${action.label} (${action.keys.map(keyName).join(" or ")})`;
}

export function shortcutsFor(registry: Registry, id: string) {
  return registry.find(id)?.keys.join(" ");
}
