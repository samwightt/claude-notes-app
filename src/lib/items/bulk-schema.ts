import * as v from "valibot";

export const BULK_MAX = 200;

export const bulkTagSchema = v.object({
  ids: v.pipe(v.array(v.pipe(v.string(), v.uuid())), v.minLength(1), v.maxLength(BULK_MAX)),
  name: v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(100)),
});
