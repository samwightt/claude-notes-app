import { describe, expect, it } from "vite-plus/test";
import { pageCount, pageHref, pageWindow, parsePage } from "./pagination";

describe("parsePage", () => {
  it("accepts positive integers", () => {
    expect(parsePage("4")).toBe(4);
  });

  it.each([null, "", "0", "-2", "abc", "1.5", "2e3", "99999999999999999999"])(
    "falls back to page 1 for %j",
    (raw) => {
      expect(parsePage(raw)).toBe(1);
    },
  );
});

describe("pageCount", () => {
  it("is at least one page, even when empty", () => {
    expect(pageCount(0)).toBe(1);
  });

  it("splits 61 images across two pages", () => {
    expect(pageCount(60)).toBe(1);
    expect(pageCount(61)).toBe(2);
    expect(pageCount(120)).toBe(2);
    expect(pageCount(121)).toBe(3);
  });
});

describe("pageHref", () => {
  it("keeps the first page at the bare root", () => {
    expect(pageHref(1)).toBe("/");
    expect(pageHref(4)).toBe("/?page=4");
    expect(pageHref(4, new URLSearchParams("field=changed&page=2"))).toBe("/?field=changed&page=4");
    expect(pageHref(1, new URLSearchParams("sort=oldest&page=2"))).toBe("/?sort=oldest");
  });
});

describe("pageWindow", () => {
  it("lists every page when there are few", () => {
    expect(pageWindow(1, 3)).toEqual([1, 2, 3]);
    expect(pageWindow(1, 1)).toEqual([1]);
  });

  it("collapses distant pages into gaps around the current page", () => {
    expect(pageWindow(10, 20)).toEqual([1, "gap", 8, 9, 10, 11, 12, "gap", 20]);
  });

  it("fills a single skipped page instead of showing a gap", () => {
    expect(pageWindow(4, 8)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(pageWindow(4, 9)).toEqual([1, 2, 3, 4, 5, 6, "gap", 9]);
    expect(pageWindow(1, 5)).toEqual([1, 2, 3, 4, 5]);
  });
});
