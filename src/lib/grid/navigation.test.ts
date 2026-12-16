import { describe, expect, it } from "vite-plus/test";
import { landingIndex, step } from "./navigation.js";

describe("step", () => {
  it("moves one tile left and right", () => {
    expect(step(5, "left", 4, 20)).toEqual({ index: 4 });
    expect(step(5, "right", 4, 20)).toEqual({ index: 6 });
  });

  it("moves one row up and down by the column count", () => {
    expect(step(5, "down", 4, 20)).toEqual({ index: 9 });
    expect(step(5, "up", 4, 20)).toEqual({ index: 1 });
    expect(step(5, "down", 3, 20)).toEqual({ index: 8 });
  });

  it("asks for the newer page, keeping the column, when going up from the first row", () => {
    expect(step(2, "up", 4, 20)).toEqual({
      index: 2,
      page: "newer",
      landing: { kind: "bottom", column: 2 },
    });
  });

  it("clamps down to the last tile when the last row is short", () => {
    expect(step(5, "down", 4, 10)).toEqual({ index: 9 });
    expect(step(9, "down", 4, 10)).toEqual({
      index: 9,
      page: "older",
      landing: { kind: "top", column: 1 },
    });
    expect(step(8, "down", 4, 10)).toMatchObject({ index: 8, page: "older" });
  });

  it("asks for the neighbouring page at the left and right edges", () => {
    expect(step(0, "left", 4, 20)).toEqual({ index: 0, page: "newer", landing: { kind: "last" } });
    expect(step(19, "right", 4, 20)).toEqual({
      index: 19,
      page: "older",
      landing: { kind: "first" },
    });
  });

  it("selects the first tile when nothing is selected", () => {
    for (const direction of ["left", "right", "up", "down"] as const) {
      expect(step(-1, direction, 4, 20)).toEqual({ index: 0 });
    }
  });

  it("handles one column and an empty grid", () => {
    expect(step(2, "down", 1, 5)).toEqual({ index: 3 });
    expect(step(2, "up", 1, 5)).toEqual({ index: 1 });
    expect(step(0, "down", 4, 0)).toEqual({ index: 0 });
  });

  it("clamps a stale index and handles more columns than tiles", () => {
    expect(step(30, "right", 4, 10)).toEqual({
      index: 9,
      page: "older",
      landing: { kind: "first" },
    });
    expect(step(30, "left", 4, 10)).toEqual({ index: 8 });
    expect(step(1, "down", 8, 3)).toMatchObject({ index: 1, page: "older" });
  });
});

describe("landingIndex", () => {
  it("resolves each landing on a page of 10 with 4 columns", () => {
    expect(landingIndex({ kind: "first" }, 10, 4)).toBe(0);
    expect(landingIndex({ kind: "last" }, 10, 4)).toBe(9);
    expect(landingIndex({ kind: "top", column: 2 }, 10, 4)).toBe(2);
    expect(landingIndex({ kind: "bottom", column: 1 }, 10, 4)).toBe(9);
    expect(landingIndex({ kind: "bottom", column: 3 }, 10, 4)).toBe(9);
    expect(landingIndex({ kind: "top", column: 3 }, 2, 4)).toBe(1);
  });
});
