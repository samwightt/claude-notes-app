import * as v from "valibot";

export const MAX_KEYS = 4;

export const shortcutSchema = v.object({
  actionId: v.pipe(v.string(), v.regex(/^[a-z][a-z0-9.-]*$/), v.maxLength(64)),
  keys: v.pipe(
    v.array(v.pipe(v.string(), v.minLength(1), v.maxLength(20))),
    v.maxLength(MAX_KEYS),
    v.check((keys) => new Set(keys).size === keys.length, "Keys must be different"),
  ),
});
