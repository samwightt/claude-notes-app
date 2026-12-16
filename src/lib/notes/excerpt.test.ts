import { describe, expect, it } from "vite-plus/test";
import { noteExcerpt, noteName } from "./excerpt";

describe("noteExcerpt", () => {
  it("keeps short text and trims whitespace", () => {
    expect(noteExcerpt("  hello\nworld \n")).toBe("hello\nworld");
  });
  it("cuts long text with an ellipsis", () => {
    expect(noteExcerpt("abcdef ghij", 6)).toBe("abcdef…");
  });
  it("treats a missing body as empty", () => {
    expect(noteExcerpt(null)).toBe("");
  });
});

describe("noteName", () => {
  it("uses the first non-empty line", () => {
    expect(noteName("\n  Shopping list \nmilk")).toBe("Shopping list");
  });
  it("shortens a long first line", () => {
    expect(noteName("x".repeat(100), 10)).toBe("xxxxxxxxxx…");
  });
  it("names an empty note", () => {
    expect(noteName("   ")).toBe("Empty note");
    expect(noteName(null)).toBe("Empty note");
  });
});
