import { describe, expect, it } from "vite-plus/test";
import * as v from "valibot";
import { linkUrlSchema, normalizeLinkUrl } from "./link-url";

describe("normalizeLinkUrl", () => {
  it("lowercases the host and drops the fragment and credentials", () => {
    expect(normalizeLinkUrl("HTTPS://User:pw@Example.COM/Path#section")).toBe(
      "https://example.com/Path",
    );
  });

  it("adds the root slash and drops default ports", () => {
    expect(normalizeLinkUrl("https://example.com")).toBe("https://example.com/");
    expect(normalizeLinkUrl("http://example.com:80/a")).toBe("http://example.com/a");
    expect(normalizeLinkUrl("https://example.com:8443/a")).toBe("https://example.com:8443/a");
  });

  it("removes tracking parameters and sorts the rest", () => {
    expect(normalizeLinkUrl("https://example.com/a?b=2&utm_source=x&a=1&fbclid=z")).toBe(
      "https://example.com/a?a=1&b=2",
    );
    expect(normalizeLinkUrl("https://example.com/?utm_medium=x")).toBe("https://example.com/");
  });

  it("trims surrounding whitespace and is idempotent", () => {
    const once = normalizeLinkUrl("  https://Example.com/a?b=1&a=2 ");
    expect(normalizeLinkUrl(once)).toBe(once);
  });

  it("punycodes international hosts and drops an empty query", () => {
    expect(normalizeLinkUrl("https://BÜCHER.example/a?")).toBe("https://xn--bcher-kva.example/a");
  });

  it("rejects other schemes and garbage", () => {
    for (const bad of ["javascript:alert(1)", "ftp://example.com", "mailto:a@b.c", "nope", ""]) {
      expect(() => normalizeLinkUrl(bad)).toThrow(/http|spaces/);
    }
  });
});

describe("linkUrlSchema", () => {
  it("accepts http and https only", () => {
    expect(v.is(linkUrlSchema, "https://example.com")).toBe(true);
    expect(v.is(linkUrlSchema, "http://example.com")).toBe(true);
    expect(v.is(linkUrlSchema, "file:///etc/passwd")).toBe(false);
    expect(v.is(linkUrlSchema, "https://example.com/a b")).toBe(false);
  });
});
