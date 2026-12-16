import { describe, expect, it } from "vite-plus/test";
import { extractMetadata, MAX_DESCRIPTION_LENGTH, MAX_TITLE_LENGTH, MAX_URL_LENGTH } from "./index";

const PAGE = "https://www.example.com/posts/hello?ref=1";

const openGraphOnly = `<!doctype html><html><head>
<meta property="og:title" content="OG Title">
<meta property="og:description" content="OG description">
<meta property="og:image" content="https://cdn.example.com/og.png">
<meta property="og:site_name" content="Example Blog">
<meta property="og:url" content="https://example.com/posts/hello">
</head><body></body></html>`;

const twitterOnly = `<html><head>
<meta name="twitter:title" content="Tweet Title">
<meta name="twitter:description" content="Tweet description">
<meta name="twitter:image" content="/img/card.jpg">
</head></html>`;

const plain = `<html><head><title>
  Just   a
  title </title><meta name="description" content="Plain description"></head></html>`;

describe("extractMetadata", () => {
  it("reads OpenGraph tags", () => {
    expect(extractMetadata(openGraphOnly, PAGE)).toEqual({
      title: "OG Title",
      description: "OG description",
      imageUrl: "https://cdn.example.com/og.png",
      siteName: "Example Blog",
      faviconUrl: "https://www.example.com/favicon.ico",
      canonicalUrl: "https://example.com/posts/hello",
    });
  });

  it("reads Twitter card tags and resolves the relative image", () => {
    const meta = extractMetadata(twitterOnly, PAGE);
    expect(meta.title).toBe("Tweet Title");
    expect(meta.description).toBe("Tweet description");
    expect(meta.imageUrl).toBe("https://www.example.com/img/card.jpg");
  });

  it("falls back to <title> and the description meta, collapsing whitespace", () => {
    const meta = extractMetadata(plain, PAGE);
    expect(meta.title).toBe("Just a title");
    expect(meta.description).toBe("Plain description");
    expect(meta.imageUrl).toBeNull();
  });

  it("prefers og over twitter over plain for title, description and image", () => {
    const html = `<head><title>Plain</title>
      <meta name="description" content="plain d">
      <meta name="twitter:title" content="tw t"><meta name="twitter:description" content="tw d">
      <meta name="twitter:image" content="/tw.png">
      <meta property="og:title" content="og t"><meta property="og:description" content="og d">
      <meta property="og:image" content="/og.png"></head>`;
    expect(extractMetadata(html, PAGE)).toMatchObject({
      title: "og t",
      description: "og d",
      imageUrl: "https://www.example.com/og.png",
    });
    const noOg = html.replace(/og:/g, "x:");
    expect(extractMetadata(noOg, PAGE)).toMatchObject({
      title: "tw t",
      description: "tw d",
      imageUrl: "https://www.example.com/tw.png",
    });
    const plainOnly = noOg.replace(/twitter:/g, "y:");
    expect(extractMetadata(plainOnly, PAGE)).toMatchObject({
      title: "Plain",
      description: "plain d",
      imageUrl: null,
    });
  });

  it("uses og:image:secure_url when og:image is missing or unusable", () => {
    const html = `<meta property="og:image" content="data:image/png;base64,AAAA">
      <meta property="og:image:secure_url" content="https://cdn.example.com/s.png">
      <meta name="twitter:image" content="/tw.png">`;
    expect(extractMetadata(html, PAGE).imageUrl).toBe("https://cdn.example.com/s.png");
  });

  it("ignores non-http(s) image URLs and falls through to the next source", () => {
    const html = `<meta property="og:image" content="javascript:alert(1)">
      <meta name="twitter:image" content="ftp://example.com/a.png">`;
    expect(extractMetadata(html, PAGE).imageUrl).toBeNull();
    const withFallback = `${html}<meta name="twitter:image:src" content="//cdn.example.com/b.png">`;
    expect(extractMetadata(withFallback, PAGE).imageUrl).toBe("https://cdn.example.com/b.png");
  });

  it("resolves relative URLs against <base href>", () => {
    const html = `<head><base href="https://static.example.org/assets/">
      <meta property="og:image" content="pic.png">
      <link rel="icon" href="fav.png">
      <link rel="canonical" href="../canon"></head>`;
    expect(extractMetadata(html, PAGE)).toMatchObject({
      imageUrl: "https://static.example.org/assets/pic.png",
      faviconUrl: "https://static.example.org/assets/fav.png",
      canonicalUrl: "https://static.example.org/canon",
    });
  });

  it("resolves a relative <base href> against the page URL and ignores unusable ones", () => {
    const relative = `<base href="/docs/"><meta property="og:image" content="a.png">`;
    expect(extractMetadata(relative, PAGE).imageUrl).toBe("https://www.example.com/docs/a.png");
    const bad = `<base href="javascript:void(0)"><meta property="og:image" content="/a.png">`;
    expect(extractMetadata(bad, PAGE).imageUrl).toBe("https://www.example.com/a.png");
  });

  it("decodes HTML entities", () => {
    const html = `<head><title>Tom &amp; Jerry&#39;s &quot;Show&quot; &eacute;</title>
      <meta property="og:description" content="a &lt;b&gt; &amp;amp; c&nbsp;d">
      <meta property="og:image" content="/i.png?a=1&amp;b=2"></head>`;
    const meta = extractMetadata(html, PAGE);
    expect(meta.title).toBe(`Tom & Jerry's "Show" é`);
    expect(meta.description).toBe("a <b> &amp; c d");
    expect(meta.imageUrl).toBe("https://www.example.com/i.png?a=1&b=2");
  });

  it("returns only fallbacks when the page has nothing", () => {
    expect(extractMetadata("", PAGE)).toEqual({
      title: null,
      description: null,
      imageUrl: null,
      siteName: "www.example.com",
      faviconUrl: "https://www.example.com/favicon.ico",
      canonicalUrl: null,
    });
    expect(extractMetadata("<html><body>hi</body></html>", PAGE).title).toBeNull();
  });

  it("treats empty and whitespace-only values as missing", () => {
    const html = `<title>  </title><meta property="og:title" content="   ">
      <meta property="og:description" content=""><meta property="og:site_name" content=" ">`;
    expect(extractMetadata(html, PAGE)).toMatchObject({
      title: null,
      description: null,
      siteName: "www.example.com",
    });
  });

  it("falls through an empty og:title to the next source", () => {
    const html = `<title>Real</title><meta property="og:title" content="">`;
    expect(extractMetadata(html, PAGE).title).toBe("Real");
  });

  it("uses a later duplicate tag when the first is empty or unusable", () => {
    const html = `<meta property="og:title" content=""><meta property="og:title" content="Real">
      <meta property="og:image" content="javascript:x"><meta property="og:image" content="/ok.png">
      <title></title><title>Second</title>`;
    expect(extractMetadata(html, PAGE)).toMatchObject({
      title: "Real",
      imageUrl: "https://www.example.com/ok.png",
    });
    expect(extractMetadata("<title></title><title>Second</title>", PAGE).title).toBe("Second");
  });

  it("strips control and zero-width characters", () => {
    const html = `<meta property="og:title" content="a\u0000b\u200bc\u0007d">`;
    expect(extractMetadata(html, PAGE).title).toBe("abcd");
  });

  it("copes with malformed markup", () => {
    const html = `<html><head><title>Broken</title><meta property="og:description" content="still found">
      <meta property=og:image content=/x.png><link rel=icon href=/i.ico
      <body><div><p>unclosed <b>tags<<<>>> &bogus; </div>`;
    const meta = extractMetadata(html, PAGE);
    expect(meta.title).toEqual(expect.any(String));
    expect(meta.description).toBe("still found");
    expect(meta.imageUrl).toBe("https://www.example.com/x.png");
    expect(meta.siteName).toBe("www.example.com");
    expect(extractMetadata("<<<>>>&&&<meta", PAGE).siteName).toBe("www.example.com");
    expect(extractMetadata(`<meta property=og:image content=/x.png>`, PAGE).imageUrl).toBe(
      "https://www.example.com/x.png",
    );
  });

  it("does not choke on very deeply nested markup", () => {
    const html = `<meta property="og:title" content="deep">${"<div>".repeat(50_000)}`;
    expect(extractMetadata(html, PAGE).title).toBe("deep");
  });

  it("matches property and name case-insensitively and takes the first occurrence", () => {
    const html = `<META PROPERTY="OG:Title" CONTENT="First"><meta property="og:title" content="Second">`;
    expect(extractMetadata(html, PAGE).title).toBe("First");
  });

  it("ignores <title> inside inline SVG", () => {
    const html = `<body><svg><title>Icon label</title></svg></body><head><title>Real</title></head>`;
    expect(extractMetadata(html, PAGE).title).toBe("Real");
    expect(extractMetadata(`<body><svg><title>Icon</title></svg></body>`, PAGE).title).toBeNull();
  });

  it("falls back to the hostname for the site name", () => {
    expect(extractMetadata("<title>x</title>", "http://blog.example.net:8080/a").siteName).toBe(
      "blog.example.net",
    );
  });

  it("caps text lengths", () => {
    const html = `<title>${"t".repeat(MAX_TITLE_LENGTH + 50)}</title>
      <meta name="description" content="${"d".repeat(MAX_DESCRIPTION_LENGTH + 50)}">`;
    const meta = extractMetadata(html, PAGE);
    expect(Array.from(meta.title!)).toHaveLength(MAX_TITLE_LENGTH);
    expect(meta.title!.endsWith("…")).toBe(true);
    expect(Array.from(meta.description!)).toHaveLength(MAX_DESCRIPTION_LENGTH);
  });

  it("does not split astral characters when capping", () => {
    const html = `<title>${"😀".repeat(MAX_TITLE_LENGTH + 5)}</title>`;
    const title = extractMetadata(html, PAGE).title!;
    expect(Array.from(title)).toHaveLength(MAX_TITLE_LENGTH);
    expect(title).not.toMatch(/[\ud800-\udbff](?![\udc00-\udfff])/);
  });

  it("drops URLs that are too long", () => {
    const html = `<meta property="og:image" content="/${"a".repeat(MAX_URL_LENGTH)}">`;
    expect(extractMetadata(html, PAGE).imageUrl).toBeNull();
  });

  describe("favicon", () => {
    it("accepts icon, shortcut icon and apple-touch-icon", () => {
      expect(extractMetadata(`<link rel="icon" href="/a.png">`, PAGE).faviconUrl).toBe(
        "https://www.example.com/a.png",
      );
      expect(extractMetadata(`<link rel="Shortcut Icon" href="/b.ico">`, PAGE).faviconUrl).toBe(
        "https://www.example.com/b.ico",
      );
      expect(extractMetadata(`<link rel="apple-touch-icon" href="/c.png">`, PAGE).faviconUrl).toBe(
        "https://www.example.com/c.png",
      );
    });

    it("prefers the largest declared size", () => {
      const html = `<link rel="icon" sizes="16x16" href="/16.png">
        <link rel="icon" sizes="64x64" href="/64.png">
        <link rel="icon" sizes="32x32" href="/32.png">`;
      expect(extractMetadata(html, PAGE).faviconUrl).toBe("https://www.example.com/64.png");
    });

    it("treats sizes=any as large and handles multiple sizes in one attribute", () => {
      const svg = `<link rel="icon" sizes="48x48" href="/48.png"><link rel="icon" sizes="any" href="/i.svg">`;
      expect(extractMetadata(svg, PAGE).faviconUrl).toBe("https://www.example.com/i.svg");
      const multi = `<link rel="icon" sizes="16x16 96x96" href="/multi.ico"><link rel="icon" sizes="32x32" href="/s.png">`;
      expect(extractMetadata(multi, PAGE).faviconUrl).toBe("https://www.example.com/multi.ico");
    });

    it("prefers rel=icon over apple-touch-icon at equal size, then document order", () => {
      const html = `<link rel="apple-touch-icon" href="/apple.png"><link rel="icon" href="/one.png"><link rel="icon" href="/two.png">`;
      expect(extractMetadata(html, PAGE).faviconUrl).toBe("https://www.example.com/one.png");
    });

    it("skips unusable icons and falls back to /favicon.ico", () => {
      const html = `<link rel="icon" href="data:image/png;base64,AAAA"><link rel="icon">`;
      expect(extractMetadata(html, "https://example.com/a/b/c").faviconUrl).toBe(
        "https://example.com/favicon.ico",
      );
    });

    it("prefers rel=icon over a larger apple-touch-icon and handles multi-token rels", () => {
      const html = `<link rel="apple-touch-icon" sizes="180x180" href="/a.png"><link rel="alternate icon" sizes="32x32" href="/i.png">`;
      expect(extractMetadata(html, PAGE).faviconUrl).toBe("https://www.example.com/i.png");
      const precomposed = `<link rel="apple-touch-icon-precomposed" href="/p.png">`;
      expect(extractMetadata(precomposed, PAGE).faviconUrl).toBe("https://www.example.com/p.png");
    });

    it("ignores malformed sizes and a bare shortcut rel", () => {
      const html = `<link rel="icon" sizes="huge" href="/h.png"><link rel="icon" sizes="16x32" href="/r.png"><link rel="shortcut" href="/s.png">`;
      expect(extractMetadata(html, PAGE).faviconUrl).toBe("https://www.example.com/r.png");
    });

    it("does not treat stylesheet links as icons", () => {
      expect(extractMetadata(`<link rel="stylesheet" href="/s.css">`, PAGE).faviconUrl).toBe(
        "https://www.example.com/favicon.ico",
      );
    });
  });

  describe("canonical URL", () => {
    it("prefers link rel=canonical over og:url", () => {
      const html = `<link rel="canonical" href="/canon"><meta property="og:url" content="https://other.example/x">`;
      expect(extractMetadata(html, PAGE).canonicalUrl).toBe("https://www.example.com/canon");
    });

    it("ignores non-http canonical links", () => {
      expect(
        extractMetadata(`<link rel="canonical" href="mailto:a@b.c">`, PAGE).canonicalUrl,
      ).toBeNull();
    });
  });

  it("accepts name/property interchangeably, twitter:image:src, and og:image before secure_url", () => {
    expect(extractMetadata(`<meta name="og:title" content="N">`, PAGE).title).toBe("N");
    expect(extractMetadata(`<meta property="twitter:title" content="P">`, PAGE).title).toBe("P");
    expect(extractMetadata(`<meta name="twitter:image:src" content="/s.png">`, PAGE).imageUrl).toBe(
      "https://www.example.com/s.png",
    );
    const both = `<meta property="og:image:secure_url" content="/secure.png"><meta property="og:image" content="/plain.png">`;
    expect(extractMetadata(both, PAGE).imageUrl).toBe("https://www.example.com/plain.png");
  });

  it("applies <base> even when it comes after the tags that use it, and ignores it in no case", () => {
    const html = `<meta property="og:image" content="a.png"><base href="https://b.example/x/">`;
    expect(extractMetadata(html, PAGE).imageUrl).toBe("https://b.example/x/a.png");
  });

  it("reads tags inside <template> but not <noscript>", () => {
    const html = `<template><meta property="og:title" content="T"></template>`;
    expect(extractMetadata(html, PAGE).title).toBe("T");
    const noscript = `<noscript><meta property="og:title" content="N"></noscript>`;
    expect(extractMetadata(noscript, PAGE).title).toBeNull();
  });

  it("trims and encodes URLs with whitespace, and caps the resolved length", () => {
    const spaced = `<meta property="og:image" content="  /my image.png ">`;
    expect(extractMetadata(spaced, PAGE).imageUrl).toBe("https://www.example.com/my%20image.png");
    const encoded = `<meta property="og:image" content="/${"%20 ".repeat(MAX_URL_LENGTH / 4)}">`;
    expect(extractMetadata(encoded, PAGE).imageUrl).toBeNull();
  });

  it("handles http pages and IPv6 hosts", () => {
    expect(extractMetadata("", "http://[::1]:3000/a").faviconUrl).toBe(
      "http://[::1]:3000/favicon.ico",
    );
  });

  it("throws for an invalid or non-http base URL", () => {
    expect(() => extractMetadata("<title>x</title>", "ftp://example.com/")).toThrow(/http/);
  });

  it("throws for an invalid base URL", () => {
    expect(() => extractMetadata("<title>x</title>", "not a url")).toThrow(/invalid/i);
  });
});
