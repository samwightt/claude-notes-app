export type Direction = "left" | "right" | "up" | "down";

export type Landing =
  | { kind: "first" }
  | { kind: "last" }
  | { kind: "top"; column: number }
  | { kind: "bottom"; column: number };

export type Step = { index: number; page?: "newer" | "older"; landing?: Landing };

export function landingIndex(landing: Landing, count: number, columns: number) {
  const last = Math.max(0, count - 1);
  switch (landing.kind) {
    case "first":
      return 0;
    case "last":
      return last;
    case "top":
      return Math.min(landing.column, last);
    case "bottom":
      return Math.min(Math.floor(last / columns) * columns + landing.column, last);
  }
}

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
      return current === 0
        ? { index: 0, page: "newer", landing: { kind: "last" } }
        : { index: current - 1 };
    case "right":
      return current === last
        ? { index: last, page: "older", landing: { kind: "first" } }
        : { index: current + 1 };
    case "up":
      if (current - columns >= 0) return { index: current - columns };
      return {
        index: current,
        page: "newer",
        landing: { kind: "bottom", column: current % columns },
      };
    case "down": {
      const next = current + columns;
      if (next <= last) return { index: next };
      const lastRowStart = Math.floor(last / columns) * columns;
      if (current < lastRowStart) return { index: last };
      return { index: current, page: "older", landing: { kind: "top", column: current % columns } };
    }
  }
}
