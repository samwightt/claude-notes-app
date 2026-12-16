import { describe, expect, it } from "vite-plus/test";
import { boardCounts, countLabel, rangeLabel } from "./count-label";

describe("countLabel", () => {
  it("names images alone", () => {
    expect(countLabel(boardCounts({ images: 1, notes: 0 }))).toBe("1 image");
    expect(countLabel(boardCounts({ images: 2, notes: 0 }))).toBe("2 images");
  });
  it("names notes alone", () => {
    expect(countLabel(boardCounts({ images: 0, notes: 1 }))).toBe("1 note");
    expect(countLabel(boardCounts({ images: 0, notes: 3 }))).toBe("3 notes");
  });
  it("names links alone", () => {
    expect(countLabel(boardCounts({ images: 0, notes: 0, links: 1 }))).toBe("1 link");
    expect(countLabel(boardCounts({ images: 0, notes: 0, links: 4 }))).toBe("4 links");
  });
  it("calls any mix with links items", () => {
    expect(countLabel(boardCounts({ images: 1, notes: 0, links: 1 }))).toBe("2 items");
  });
  it("calls anything with groups items", () => {
    expect(countLabel(boardCounts({ images: 2, notes: 0, groups: 1 }))).toBe("3 items");
    expect(rangeLabel(boardCounts({ images: 0, notes: 0, groups: 61 }), 2, 60)).toBe(
      "61–61 of 61 items",
    );
  });
  it("calls a mix items", () => {
    expect(countLabel(boardCounts({ images: 2, notes: 1 }))).toBe("3 items");
  });
});

describe("rangeLabel", () => {
  const counts = boardCounts({ images: 100, notes: 20, links: 10 });

  it("is the plain count when everything fits on one page", () => {
    expect(rangeLabel(boardCounts({ images: 3, notes: 0 }), 1, 60)).toBe("3 images");
    expect(rangeLabel(boardCounts({ images: 60, notes: 0 }), 1, 60)).toBe("60 images");
  });

  it("shows the range being viewed on each page", () => {
    expect(rangeLabel(counts, 1, 60)).toBe("1–60 of 130 items");
    expect(rangeLabel(counts, 2, 60)).toBe("61–120 of 130 items");
    expect(rangeLabel(counts, 3, 60)).toBe("121–130 of 130 items");
  });

  it("uses the same noun as the count for mixed and single-kind libraries", () => {
    expect(rangeLabel(boardCounts({ images: 0, notes: 61 }), 2, 60)).toBe("61–61 of 61 notes");
    expect(rangeLabel(boardCounts({ images: 0, notes: 0, links: 0 }), 1, 60)).toBe("0 images");
  });
});
