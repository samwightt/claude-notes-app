import { parse, type DefaultTreeAdapterMap } from "parse5";

type ParentNode = DefaultTreeAdapterMap["parentNode"];
type Element = DefaultTreeAdapterMap["element"];

export type LinkMetadata = {
  title: string | null;
  description: string | null;
  imageUrl: string | null;
  siteName: string;
  faviconUrl: string;
  canonicalUrl: string | null;
};

export const MAX_TITLE_LENGTH = 300;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_SITE_NAME_LENGTH = 100;
export const MAX_URL_LENGTH = 2048;

const HTML_NAMESPACE = "http://www.w3.org/1999/xhtml";
const ICON_RELS = new Map([
  ["icon", 0],
  ["apple-touch-icon", 1],
  ["apple-touch-icon-precomposed", 1],
]);
const ANY_SIZE = 512;

type IconCandidate = { href: string; size: number; rank: number; order: number };

type Collected = {
  meta: Map<string, string[]>;
  title: string | null;
  base: string | null;
  canonical: string | null;
  icons: IconCandidate[];
};

function attr(element: Element, name: string) {
  return element.attrs.find((a) => a.name === name)?.value;
}

function clean(value: string | null | undefined, max: number) {
  const collapsed = value
    // eslint-disable-next-line no-control-regex
    ?.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200d\ufffd\u2060\ufeff]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!collapsed) return null;
  const chars = Array.from(collapsed);
  return chars.length > max
    ? `${chars
        .slice(0, max - 1)
        .join("")
        .trimEnd()}…`
    : collapsed;
}

function resolveHttpUrl(value: string | null | undefined, base: URL) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed, base);
    const isHttp = url.protocol === "http:" || url.protocol === "https:";
    return isHttp && url.href.length <= MAX_URL_LENGTH ? url.href : null;
  } catch {
    return null;
  }
}

function iconSize(sizes: string | undefined) {
  if (!sizes) return 0;
  let best = 0;
  for (const token of sizes.toLowerCase().split(/\s+/)) {
    if (token === "any") best = Math.max(best, ANY_SIZE);
    const match = /^(\d+)x(\d+)$/.exec(token);
    if (match) best = Math.max(best, Math.min(Number(match[1]), Number(match[2])));
  }
  return best;
}

function collect(html: string): Collected {
  const found: Collected = { meta: new Map(), title: null, base: null, canonical: null, icons: [] };
  const stack: ParentNode[] = [parse(html)];
  let order = 0;

  while (stack.length) {
    const node = stack.pop()!;
    const children = "content" in node ? node.content.childNodes : node.childNodes;
    for (let i = children.length - 1; i >= 0; i--) {
      const child = children[i];
      if ("tagName" in child) stack.push(child);
    }
    if (!("tagName" in node) || node.namespaceURI !== HTML_NAMESPACE) continue;

    if (node.tagName === "meta") {
      const key = (attr(node, "property") ?? attr(node, "name"))?.trim().toLowerCase();
      const content = attr(node, "content");
      if (key && content !== undefined)
        found.meta.set(key, [...(found.meta.get(key) ?? []), content]);
    } else if (node.tagName === "title" && !clean(found.title, MAX_TITLE_LENGTH)) {
      found.title = node.childNodes.map((c) => ("value" in c ? c.value : "")).join("");
    } else if (node.tagName === "base" && found.base === null) {
      found.base = attr(node, "href") ?? null;
    } else if (node.tagName === "link") {
      const rels = (attr(node, "rel") ?? "").toLowerCase().split(/\s+/);
      const href = attr(node, "href");
      if (!href) continue;
      if (rels.includes("canonical") && found.canonical === null) found.canonical = href;
      const rank = rels.map((rel) => ICON_RELS.get(rel)).find((r) => r !== undefined);
      if (rank !== undefined) {
        found.icons.push({ href, size: iconSize(attr(node, "sizes")), rank, order: order++ });
      }
    }
  }
  return found;
}

function bestIcon(icons: IconCandidate[], base: URL) {
  const sorted = [...icons].sort((a, b) => a.rank - b.rank || b.size - a.size || a.order - b.order);
  for (const icon of sorted) {
    const url = resolveHttpUrl(icon.href, base);
    if (url) return url;
  }
  return null;
}

export function extractMetadata(html: string, baseUrl: string | URL): LinkMetadata {
  const pageUrl = new URL(baseUrl);
  if (pageUrl.protocol !== "http:" && pageUrl.protocol !== "https:") {
    throw new TypeError("Base URL must be http or https");
  }
  const found = collect(html);
  const base = resolveHttpUrl(found.base, pageUrl);
  const resolveAgainst = base ? new URL(base) : pageUrl;

  const firstText = (keys: string[], max: number) => {
    for (const key of keys) {
      for (const raw of found.meta.get(key) ?? []) {
        const value = clean(raw, max);
        if (value) return value;
      }
    }
    return null;
  };

  const firstUrl = (keys: string[]) => {
    for (const key of keys) {
      for (const raw of found.meta.get(key) ?? []) {
        const url = resolveHttpUrl(raw, resolveAgainst);
        if (url) return url;
      }
    }
    return null;
  };

  return {
    title:
      firstText(["og:title", "twitter:title"], MAX_TITLE_LENGTH) ??
      clean(found.title, MAX_TITLE_LENGTH),
    description: firstText(
      ["og:description", "twitter:description", "description"],
      MAX_DESCRIPTION_LENGTH,
    ),
    imageUrl: firstUrl(["og:image", "og:image:secure_url", "twitter:image", "twitter:image:src"]),
    siteName:
      firstText(["og:site_name"], MAX_SITE_NAME_LENGTH) ??
      clean(pageUrl.hostname, MAX_SITE_NAME_LENGTH)!,
    faviconUrl: bestIcon(found.icons, resolveAgainst) ?? new URL("/favicon.ico", pageUrl).href,
    canonicalUrl: resolveHttpUrl(found.canonical, resolveAgainst) ?? firstUrl(["og:url"]),
  };
}
