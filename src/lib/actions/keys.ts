export const layers = ["dialog", "form", "toast", "page"] as const;
export type Layer = (typeof layers)[number];

export const arrowAndVim = {
  left: ["ArrowLeft", "h"],
  right: ["ArrowRight", "l"],
  up: ["ArrowUp", "k"],
  down: ["ArrowDown", "j"],
};
