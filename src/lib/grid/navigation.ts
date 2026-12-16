export type Direction = "left" | "right" | "up" | "down";

export type Step = { index: number; page?: "newer" | "older" };

export function columnCount(list: Element) {
  const tracks = getComputedStyle(list).gridTemplateColumns.split(" ").filter(Boolean);
  return Math.max(1, tracks.length);
}

export function step(current: number, direction: Direction, columns: number, count: number): Step {
  if (count <= 0) return { index: 0 };
  const last = count - 1;
  if (current < 0) return { index: 0 };
  current = Math.min(current, last);
  switch (direction) {
    case "left":
      return current === 0 ? { index: 0, page: "newer" } : { index: current - 1 };
    case "right":
      return current === last ? { index: last, page: "older" } : { index: current + 1 };
    case "up":
      return { index: current - columns < 0 ? current : current - columns };
    case "down": {
      const next = current + columns;
      if (next <= last) return { index: next };
      const lastRowStart = Math.floor(last / columns) * columns;
      return { index: current >= lastRowStart ? current : last };
    }
  }
}
