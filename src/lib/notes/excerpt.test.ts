import { describe, expect, it } from "vite-plus/test";
import { noteExcerpt, noteName, noteRest } from "./excerpt";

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

describe("noteRest", () => {
  it("drops the first line that the title already shows", () => {
    expect(noteRest("\n Shopping list \nmilk\neggs")).toBe("milk\neggs");
  });
  it("is empty for a one-line note", () => {
    expect(noteRest("just a title")).toBe("");
  });
  it("keeps everything when the title was cut short", () => {
    const long = "x".repeat(70);
    expect(noteRest(`${long}\nmore`)).toBe(`${long}\nmore`);
  });
  it("treats a missing body as empty", () => {
    expect(noteRest(null)).toBe("");
  });
});
