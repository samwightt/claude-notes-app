import * as v from "valibot";
import { boardHref } from "./board-href.js";

const tagName = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100));

export function parseTagFilter(params: URLSearchParams) {
  const result = v.safeParse(tagName, params.get("tag"));
  return result.success ? result.output : null;
}

export function tagHref(name: string | null, params?: URLSearchParams) {
  return boardHref(params, { tag: name });
}
