import * as v from "valibot";

const TRACKING_PARAMS =
  /^(utm_[a-z0-9_]+|fbclid|gclid|dclid|msclkid|mc_cid|mc_eid|igshid|_hsenc|_hsmi)$/i;

export const linkUrlSchema = v.pipe(
  v.string(),
  v.trim(),
  v.regex(/^\S+$/, "URLs cannot contain spaces"),
  v.check((value) => {
    try {
      return ["http:", "https:"].includes(new URL(value).protocol);
    } catch {
      return false;
    }
  }, "Enter an http or https URL"),
);

function normalized(url: URL) {
  const clean = new URL(url);
  clean.hash = "";
  const kept = new URLSearchParams();
  for (const [key, value] of clean.searchParams) {
    if (!TRACKING_PARAMS.test(key)) kept.append(key, value);
  }
  kept.sort();
  clean.search = kept.toString();
  if (clean.pathname === "/" && !clean.search) return `${clean.origin}/`;
  const result = clean.toString();
  return result.endsWith("?") ? result.slice(0, -1) : result;
}

export function parseLinkUrl(input: string) {
  const parsed = v.safeParse(linkUrlSchema, input);
  if (!parsed.success) throw new Error(parsed.issues[0].message);
  const url = new URL(parsed.output);
  url.username = "";
  url.password = "";
  return { url: url.href, normalizedUrl: normalized(url), host: linkHost(url.href) };
}

export function normalizeLinkUrl(input: string) {
  return parseLinkUrl(input).normalizedUrl;
}

export function withScheme(input: string) {
  const trimmed = input.trim();
  if (!trimmed || /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)) return trimmed;
  if (/^(mailto|javascript|data|tel|file):/i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export const addLinkSchema = v.object({
  url: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "Enter a URL"),
    v.transform(withScheme),
    linkUrlSchema,
  ),
});

export function linkHost(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export const LINK_SAVE_FAILED = "Could not save the link";
export const LINK_SAVED = "Link saved";
export const LINK_SAVED_NO_PREVIEW = "Saved, but the preview could not be queued";

export function linkSavedMessage(queued: boolean) {
  return queued ? LINK_SAVED : LINK_SAVED_NO_PREVIEW;
}

function urlLines(text: string) {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"));
}

function asLinkUrl(value: string) {
  const parsed = v.safeParse(linkUrlSchema, value);
  return parsed.success && /^https?:\/\//i.test(parsed.output) ? parsed.output : null;
}

export function singleUrl(text: string, uriList = false) {
  const lines = uriList ? urlLines(text) : [text.trim()];
  const urls = [...new Set(lines.map(asLinkUrl))];
  return urls.length === 1 ? urls[0] : null;
}

export function urlFromTransfer(transfer: Pick<DataTransfer, "files" | "getData"> | null) {
  if (!transfer || transfer.files.length > 0) return null;
  return (
    singleUrl(transfer.getData("text/uri-list"), true) ?? singleUrl(transfer.getData("text/plain"))
  );
}
