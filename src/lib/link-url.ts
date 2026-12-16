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

export function normalizeLinkUrl(input: string) {
  const parsed = v.safeParse(linkUrlSchema, input);
  if (!parsed.success) throw new Error(parsed.issues[0].message);
  const url = new URL(parsed.output);
  url.hash = "";
  url.username = "";
  url.password = "";
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (!TRACKING_PARAMS.test(key)) kept.append(key, value);
  }
  kept.sort();
  url.search = kept.toString();
  if (url.pathname === "/" && !url.search) return `${url.origin}/`;
  const normalized = url.toString();
  return normalized.endsWith("?") ? normalized.slice(0, -1) : normalized;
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
