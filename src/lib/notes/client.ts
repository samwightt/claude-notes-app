import { NOTE_MAX_LENGTH } from "./excerpt.js";

export const NOTE_SAVE_FAILED = "Could not save the note";

export type SaveNoteResult = { ok: true } | { ok: false; error: string };

export const NOTE_TOO_LONG = `Too long for a note (max ${NOTE_MAX_LENGTH.toLocaleString("en-US")} characters)`;

export async function saveNoteRequest(body: string): Promise<SaveNoteResult> {
  if (body.trim().length > NOTE_MAX_LENGTH) return { ok: false, error: NOTE_TOO_LONG };
  try {
    const response = await fetch("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body }),
    });
    return response.ok ? { ok: true } : { ok: false, error: NOTE_SAVE_FAILED };
  } catch {
    return { ok: false, error: NOTE_SAVE_FAILED };
  }
}
