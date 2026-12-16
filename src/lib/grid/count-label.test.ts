import { describe, expect, it } from "vite-plus/test";
import { countLabel } from "./count-label";

describe("countLabel", () => {
  it("names images alone", () => {
    expect(countLabel({ images: 1, notes: 0 })).toBe("1 image");
    expect(countLabel({ images: 2, notes: 0 })).toBe("2 images");
  });
  it("names notes alone", () => {
    expect(countLabel({ images: 0, notes: 1 })).toBe("1 note");
    expect(countLabel({ images: 0, notes: 3 })).toBe("3 notes");
  });
  it("calls a mix items", () => {
    expect(countLabel({ images: 2, notes: 1 })).toBe("3 items");
  });
});
