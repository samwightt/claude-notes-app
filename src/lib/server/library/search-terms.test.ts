import { describe, expect, it } from "vite-plus/test";
import { searchTerms } from ".";

describe("searchTerms", () => {
  it("lowercases and splits on anything that is not a letter or digit", () => {
    expect(searchTerms("  Hello, WORLD-wide 42! ")).toEqual(["hello", "world", "wide", "42"]);
  });

  it("keeps non-latin letters", () => {
    expect(searchTerms("café 猫")).toEqual(["café", "猫"]);
  });

  it("keeps combining marks attached to their letters", () => {
    expect(searchTerms("cafe\u0301 नमस्ते")).toEqual(["cafe\u0301", "नमस्ते"]);
  });

  it("caps the number of terms", () => {
    expect(searchTerms("a b c d e f g h i j")).toHaveLength(8);
  });

  it("is empty for symbols only", () => {
    expect(searchTerms("!!! ---")).toEqual([]);
  });
});
