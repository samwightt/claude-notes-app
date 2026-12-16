import { describe, expect, it } from "vite-plus/test";
import { boardHref, parseBoardQuery } from "./board-query.js";

const params = (query: string) => new URLSearchParams(query);

describe("parseBoardQuery", () => {
  it("reads the page, the date filter and the tag together", () => {
    const parsed = parseBoardQuery(params("page=3&tag=%20cats%20&sort=oldest&from=2026-01-02"));
    expect(parsed.page).toBe(3);
    expect(parsed.tag).toBe("cats");
    expect(parsed.filter).toMatchObject({ sort: "oldest", field: "uploaded" });
    expect(parsed.filter.from).toEqual(new Date("2026-01-02T00:00:00Z"));
  });

  it("falls back to page 1, no tag and the default filter", () => {
    expect(parseBoardQuery(params("page=0&tag=&sort=sideways"))).toMatchObject({
      page: 1,
      tag: null,
      filter: { sort: "newest", from: null, to: null },
    });
  });
});

describe("boardHref", () => {
  it("sets and clears the page while keeping the filter and tag", () => {
    const current = params("tag=cats&sort=oldest&page=2");
    expect(boardHref(current, { page: 4 })).toBe("/?tag=cats&sort=oldest&page=4");
    expect(boardHref(current, { page: 1 })).toBe("/?tag=cats&sort=oldest");
    expect(boardHref(undefined, { page: 1 })).toBe("/");
  });

  it("changes the tag and returns to the first page", () => {
    const current = params("tag=cats&from=2026-01-01&page=3");
    expect(boardHref(current, { tag: "dogs" })).toBe("/?tag=dogs&from=2026-01-01");
    expect(boardHref(current, { tag: null })).toBe("/?from=2026-01-01");
  });

  it.each([
    [1, null, ""],
    [2, "cats", "sort=oldest"],
    [7, null, "from=2026-03-04&to=2026-03-05"],
    [3, "cats", "sort=oldest&from=2026-03-04"],
  ])("round trips page %i, tag %s and %j through the parser", (page, tag, extra) => {
    const tagged = boardHref(params(extra), { tag });
    const href = boardHref(new URL(tagged, "http://x").searchParams, { page });
    const parsed = parseBoardQuery(new URL(href, "http://x").searchParams);
    expect(parsed.page).toBe(page);
    expect(parsed.tag).toBe(tag);
    expect(parsed.filter.sort).toBe(extra.includes("oldest") ? "oldest" : "newest");
    expect(parsed.filter.from !== null).toBe(extra.includes("from="));
  });
});
