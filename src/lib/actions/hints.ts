import type { Registry } from "./registry.js";

const keyNames: Record<string, string> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Escape: "Esc",
  " ": "Space",
};

export function keyName(key: string) {
  return keyNames[key] ?? key;
}

export function hintFor(registry: Registry, id: string) {
  const action = registry.find(id);
  if (!action) return undefined;
  return `${action.label} (${action.keys.map(keyName).join(" or ")})`;
}

export function shortcutsFor(registry: Registry, id: string) {
  return registry.find(id)?.keys.join(" ");
}
