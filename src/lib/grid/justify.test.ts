import { describe, expect, it } from "vite-plus/test";
import {
  FALLBACK_RATIO,
  MAX_RATIO,
  MIN_RATIO,
  ratioOf,
  rowsFromRects,
  stepRows,
  tileRatio,
  type Rect,
} from "./justify.js";

const rect = (left: number, top: number, width = 100, height = 80): Rect => ({
  left,
  top,
  width,
  height,
});

const layout: Rect[] = [
  rect(0, 0, 200),
  rect(204, 0, 100),
  rect(308, 0, 100),
  rect(0, 84, 120),
  rect(124, 84, 300),
  rect(0, 168, 100),
];

describe("tileRatio", () => {
  it("uses the stored ratio for images", () => {
    expect(tileRatio({ kind: "image", ratio: 1.5 })).toBe(1.5);
  });

  it("clamps extreme panoramas and towers", () => {
    expect(tileRatio({ kind: "image", ratio: 10 })).toBe(MAX_RATIO);
    expect(tileRatio({ kind: "image", ratio: 0.1 })).toBe(MIN_RATIO);
  });

  it("falls back for images without known dimensions", () => {
    expect(tileRatio({ kind: "image" })).toBe(FALLBACK_RATIO);
    expect(tileRatio({ kind: "image", ratio: Number.NaN })).toBe(FALLBACK_RATIO);
    expect(tileRatio({ kind: "image", ratio: 0 })).toBe(FALLBACK_RATIO);
  });

  it("gives notes and groups a square and links the fallback ratio", () => {
    expect(tileRatio({ kind: "note" })).toBe(1);
    expect(tileRatio({ kind: "set" })).toBe(1);
    expect(tileRatio({ kind: "link" })).toBe(FALLBACK_RATIO);
  });
});

describe("ratioOf", () => {
  it("divides width by height and ignores missing or empty sizes", () => {
    expect(ratioOf(300, 200)).toBe(1.5);
    expect(ratioOf(null, 200)).toBeUndefined();
    expect(ratioOf(300, 0)).toBeUndefined();
    expect(ratioOf(undefined, undefined)).toBeUndefined();
  });
});

describe("rowsFromRects", () => {
  it("groups tiles by the row they sit in", () => {
    expect(rowsFromRects(layout)).toEqual([[0, 1, 2], [3, 4], [5]]);
  });

  it("tolerates a few pixels of rounding within a row", () => {
    expect(rowsFromRects([rect(0, 0), rect(110, 1), rect(0, 90)])).toEqual([[0, 1], [2]]);
  });

  it("returns no rows for no tiles", () => {
    expect(rowsFromRects([])).toEqual([]);
  });
});

describe("stepRows", () => {
  it("moves left and right in reading order across rows", () => {
    expect(stepRows(layout, 2, "right")).toEqual({ index: 3 });
    expect(stepRows(layout, 3, "left")).toEqual({ index: 2 });
  });

  it("turns the page at either end", () => {
    expect(stepRows(layout, 5, "right")).toEqual({
      index: 5,
      page: "older",
      landing: { kind: "first" },
    });
    expect(stepRows(layout, 0, "left")).toEqual({
      index: 0,
      page: "newer",
      landing: { kind: "last" },
    });
  });

  it("goes down to the tile nearest in horizontal position across uneven rows", () => {
    expect(stepRows(layout, 0, "down")).toEqual({ index: 3 });
    expect(stepRows(layout, 2, "down")).toEqual({ index: 4 });
    expect(stepRows(layout, 4, "down")).toEqual({ index: 5 });
  });

  it("goes up to the tile nearest in horizontal position", () => {
    expect(stepRows(layout, 5, "up")).toEqual({ index: 3 });
    expect(stepRows(layout, 4, "up")).toEqual({ index: 1 });
    expect(stepRows(layout, 3, "up")).toEqual({ index: 0 });
  });

  it("turns the page from the top and bottom rows", () => {
    expect(stepRows(layout, 1, "up")).toEqual({
      index: 1,
      page: "newer",
      landing: { kind: "last" },
    });
    expect(stepRows(layout, 5, "down")).toEqual({
      index: 5,
      page: "older",
      landing: { kind: "first" },
    });
  });

  it("starts at the first tile when nothing is selected and copes with no tiles", () => {
    expect(stepRows(layout, -1, "down")).toEqual({ index: 0 });
    expect(stepRows([], 0, "down")).toEqual({ index: 0 });
  });
});
