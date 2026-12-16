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
