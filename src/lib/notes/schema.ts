import * as v from "valibot";
import { NOTE_MAX_LENGTH } from "./excerpt";

export const noteBody = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(NOTE_MAX_LENGTH));
