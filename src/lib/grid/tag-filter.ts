import * as v from "valibot";

const tagName = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100));

export function parseTagFilter(params: URLSearchParams) {
  const result = v.safeParse(tagName, params.get("tag"));
  return result.success ? result.output : null;
}

export function tagHref(name: string | null, params?: URLSearchParams) {
  const next = new URLSearchParams(params);
  next.delete("page");
  if (name) next.set("tag", name);
  else next.delete("tag");
  const query = next.toString();
  return query ? `/?${query}` : "/";
}
