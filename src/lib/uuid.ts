import * as v from "valibot";

export const uuidSchema = v.pipe(v.string(), v.uuid());
