export const layers = ["dialog", "form", "toast", "page"] as const;
export type Layer = (typeof layers)[number];

export const arrowAndVim = {
  left: ["ArrowLeft", "h"],
  right: ["ArrowRight", "l"],
  up: ["ArrowUp", "k"],
  down: ["ArrowDown", "j"],
};

export const shiftArrowAndVim = {
  left: ["Shift+ArrowLeft", "H"],
  right: ["Shift+ArrowRight", "L"],
  up: ["Shift+ArrowUp", "K"],
  down: ["Shift+ArrowDown", "J"],
};

export const keyPairs = [...Object.values(arrowAndVim), ...Object.values(shiftArrowAndVim)];

export function normalizeKey(event: KeyboardEvent) {
  if (event.shiftKey && event.key.startsWith("Arrow")) return `Shift+${event.key}`;
  return !event.shiftKey && event.key.length === 1 ? event.key.toLowerCase() : event.key;
}
