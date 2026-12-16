import * as v from "valibot";

export const addTagSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a tag"), v.maxLength(100, "Too long")),
});

export const removeTagSchema = v.object({
  tagId: v.pipe(v.string(), v.uuid()),
});
