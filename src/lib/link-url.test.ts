import { describe, expect, it } from "vite-plus/test";
import * as v from "valibot";
import {
  addLinkSchema,
  linkHost,
  linkSavedMessage,
  linkUrlSchema,
  normalizeLinkUrl,
  withScheme,
} from "./link-url";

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

describe("withScheme", () => {
  it("adds https when the scheme is missing", () => {
    expect(withScheme(" example.com/a ")).toBe("https://example.com/a");
  });

  it("keeps existing schemes, including unsafe ones, for validation to reject", () => {
    expect(withScheme("http://example.com")).toBe("http://example.com");
    expect(withScheme("javascript:alert(1)")).toBe("javascript:alert(1)");
    expect(withScheme("")).toBe("");
  });
});

describe("addLinkSchema", () => {
  const parse = (url: string) => v.safeParse(addLinkSchema, { url });

  it("accepts a bare host and returns the https URL", () => {
    const result = parse("example.com");
    expect(result.success && result.output.url).toBe("https://example.com");
  });

  it("rejects empty input, other schemes and spaces", () => {
    expect(parse("").success).toBe(false);
    expect(parse("ftp://example.com").success).toBe(false);
    expect(parse("javascript:alert(1)").success).toBe(false);
    expect(parse("not a url").success).toBe(false);
  });
});

describe("linkHost", () => {
  it("drops www and keeps the rest of the host", () => {
    expect(linkHost("https://www.example.com/a?b=1")).toBe("example.com");
    expect(linkHost("http://blog.example.com:8080/")).toBe("blog.example.com");
  });

  it("falls back to the input when it is not a URL", () => {
    expect(linkHost("nope")).toBe("nope");
  });
});

describe("linkSavedMessage", () => {
  it("tells whether the preview was queued", () => {
    expect(linkSavedMessage(true)).toBe("Link saved");
    expect(linkSavedMessage(false)).toBe("Saved, but the preview could not be queued");
  });
});
