import { describe, expect, it } from "vite-plus/test";
import { step } from "./navigation.js";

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

  it("stays put when going up from the first row", () => {
    expect(step(2, "up", 4, 20)).toEqual({ index: 2 });
  });

  it("clamps down to the last tile when the last row is short", () => {
    expect(step(5, "down", 4, 10)).toEqual({ index: 9 });
    expect(step(9, "down", 4, 10)).toEqual({ index: 9 });
    expect(step(8, "down", 4, 10)).toEqual({ index: 8 });
  });

  it("asks for the neighbouring page at the left and right edges", () => {
    expect(step(0, "left", 4, 20)).toEqual({ index: 0, page: "newer" });
    expect(step(19, "right", 4, 20)).toEqual({ index: 19, page: "older" });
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
    expect(step(30, "right", 4, 10)).toEqual({ index: 9, page: "older" });
    expect(step(30, "left", 4, 10)).toEqual({ index: 8 });
    expect(step(1, "down", 8, 3)).toEqual({ index: 1 });
  });
});
