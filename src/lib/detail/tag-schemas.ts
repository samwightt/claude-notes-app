import * as v from "valibot";
import { uuidSchema } from "../uuid";

export const addTagSchema = v.object({
  name: v.pipe(v.string(), v.trim(), v.minLength(1, "Enter a tag"), v.maxLength(100, "Too long")),
});

export const removeTagSchema = v.object({
  tagId: uuidSchema,
});
