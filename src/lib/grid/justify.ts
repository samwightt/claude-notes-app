import type { Step } from "./navigation.js";

export const FALLBACK_RATIO = 4 / 3;
export const MIN_RATIO = 0.5;
export const MAX_RATIO = 3;

export type Rect = { left: number; top: number; width: number; height: number };

type Sized = { kind: string; width?: number | null; height?: number | null; ratio?: number };

export function tileRatio(item: Sized) {
  const known = item.ratio;
  if (item.kind === "image" && known && Number.isFinite(known) && known > 0) {
    return Math.min(MAX_RATIO, Math.max(MIN_RATIO, known));
  }
  return item.kind === "note" || item.kind === "set" ? 1 : FALLBACK_RATIO;
}

export function ratioOf(width: number | null | undefined, height: number | null | undefined) {
  return width && height && width > 0 && height > 0 ? width / height : undefined;
}

export function rowsFromRects(rects: Rect[]): number[][] {
  const rows: number[][] = [];
  let rowTop = 0;
  let rowHeight = 0;
  for (const [index, rect] of rects.entries()) {
    const current = rows.at(-1);
    if (current && Math.abs(rect.top - rowTop) < rowHeight / 2) {
      current.push(index);
      continue;
    }
    rows.push([index]);
    rowTop = rect.top;
    rowHeight = rect.height;
  }
  return rows;
}

function nearestInRow(rects: Rect[], row: number[], x: number) {
  let best = row[0];
  let bestDistance = Infinity;
  for (const index of row) {
    const distance = Math.abs(rects[index].left + rects[index].width / 2 - x);
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  }
  return best;
}

export function stepRows(
  rects: Rect[],
  current: number,
  direction: "left" | "right" | "up" | "down",
): Step {
  const count = rects.length;
  if (count === 0) return { index: 0 };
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
    case "down": {
      const rows = rowsFromRects(rects);
      const at = rows.findIndex((row) => row.includes(current));
      const target = rows[direction === "up" ? at - 1 : at + 1];
      if (!target) {
        return direction === "up"
          ? { index: current, page: "newer", landing: { kind: "last" } }
          : { index: current, page: "older", landing: { kind: "first" } };
      }
      const x = rects[current].left + rects[current].width / 2;
      return { index: nearestInRow(rects, target, x) };
    }
  }
}
