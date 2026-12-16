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
  it("names links alone", () => {
    expect(countLabel({ images: 0, notes: 0, links: 1 })).toBe("1 link");
    expect(countLabel({ images: 0, notes: 0, links: 4 })).toBe("4 links");
  });
  it("calls any mix with links items", () => {
    expect(countLabel({ images: 1, notes: 0, links: 1 })).toBe("2 items");
  });
  it("calls a mix items", () => {
    expect(countLabel({ images: 2, notes: 1 })).toBe("3 items");
  });
});
