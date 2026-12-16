import { sendJson } from "#lib/http/send-json.js";
import type { SaveResult } from "#lib/http/save-result.js";
import { NOTE_MAX_LENGTH } from "./limits.js";

export const NOTE_SAVE_FAILED = "Could not save the note";
export const NOTE_SAVED = "Note saved";
export const NOTE_TOO_LONG = `Too long for a note (max ${NOTE_MAX_LENGTH.toLocaleString("en-US")} characters)`;
const KEEPALIVE_LIMIT = 16_000;

export type SaveNoteResult = SaveResult;

export async function createNote(body: string): Promise<SaveNoteResult> {
  if (body.trim().length > NOTE_MAX_LENGTH) return { ok: false, error: NOTE_TOO_LONG };
  const response = await sendJson("/api/notes", { method: "POST", body: { body } });
  return response.ok ? { ok: true, message: NOTE_SAVED } : { ok: false, error: NOTE_SAVE_FAILED };
}

export async function putNoteBody(id: string, body: string) {
  const response = await sendJson(`/api/notes/${id}`, {
    method: "PUT",
    body: { body },
    keepalive: body.length < KEEPALIVE_LIMIT,
  });
  return response.ok;
}
