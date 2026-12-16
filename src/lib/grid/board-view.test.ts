import * as v from "valibot";
import { describe, expect, it } from "vite-plus/test";
import { boardViewSchema, nextBoardView, parseBoardView } from "./board-view";

describe("board view helpers", () => {
  it("parses known views and falls back to grid", () => {
    expect(parseBoardView("table")).toBe("table");
    expect(parseBoardView("grid")).toBe("grid");
    expect(parseBoardView("masonry")).toBe("grid");
    expect(parseBoardView(undefined)).toBe("grid");
  });

  it("toggles between grid and table", () => {
    expect(nextBoardView("grid")).toBe("table");
    expect(nextBoardView("table")).toBe("grid");
  });

  it("validates the payload", () => {
    expect(v.safeParse(boardViewSchema, { view: "table" }).success).toBe(true);
    expect(v.safeParse(boardViewSchema, { view: "list" }).success).toBe(false);
  });
});
