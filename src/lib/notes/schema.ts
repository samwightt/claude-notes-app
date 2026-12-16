import * as v from "valibot";
import { NOTE_MAX_LENGTH } from "./limits.js";

export const noteBody = v.pipe(v.string(), v.trim(), v.minLength(1), v.maxLength(NOTE_MAX_LENGTH));

export const notePayload = v.object({ body: noteBody });

export const NOTE_PAYLOAD_HINT = `Send JSON like {"body": "text"} up to ${NOTE_MAX_LENGTH} characters.`;

export function parseNotePayload(input: unknown) {
  const parsed = v.safeParse(notePayload, input);
  return parsed.success ? parsed.output.body : null;
}
