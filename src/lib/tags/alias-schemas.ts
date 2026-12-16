import * as v from "valibot";
import { uuidSchema } from "../uuid";

export const addAliasSchema = v.object({
  alias: v.pipe(
    v.string(),
    v.trim(),
    v.minLength(1, "Enter an alias"),
    v.maxLength(100, "Too long"),
  ),
});

export const removeAliasSchema = v.object({
  aliasId: uuidSchema,
});
