import { describe, expect, it } from "vite-plus/test";
import { parseTagFilter, tagHref } from "./tag-filter";

describe("parseTagFilter", () => {
  it("reads and trims the tag", () => {
    expect(parseTagFilter(new URLSearchParams("tag=%20cats%20"))).toBe("cats");
  });

  it("ignores a missing, blank or oversized tag", () => {
    expect(parseTagFilter(new URLSearchParams())).toBeNull();
    expect(parseTagFilter(new URLSearchParams("tag=%20%20"))).toBeNull();
    expect(parseTagFilter(new URLSearchParams(`tag=${"a".repeat(101)}`))).toBeNull();
  });
});

describe("tagHref", () => {
  it("links to the tag and resets the page but keeps other filters", () => {
    const params = new URLSearchParams("page=3&sort=oldest");
    expect(tagHref("big cats", params)).toBe("/?sort=oldest&tag=big+cats");
  });

  it("clears the tag", () => {
    expect(tagHref(null, new URLSearchParams("tag=x&page=2&sort=oldest"))).toBe("/?sort=oldest");
    expect(tagHref(null)).toBe("/");
  });
});
