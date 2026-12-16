import { NOTE_MAX_LENGTH } from "./limits.js";

export const NOTE_SAVE_FAILED = "Could not save the note";
export const NOTE_TOO_LONG = `Too long for a note (max ${NOTE_MAX_LENGTH.toLocaleString("en-US")} characters)`;
const KEEPALIVE_LIMIT = 16_000;

export type SaveNoteResult = { ok: true } | { ok: false; error: string };

async function send(url: string, init: RequestInit): Promise<SaveNoteResult> {
  try {
    const response = await fetch(url, {
      ...init,
      headers: { "content-type": "application/json" },
    });
    return response.ok ? { ok: true } : { ok: false, error: NOTE_SAVE_FAILED };
  } catch {
    return { ok: false, error: NOTE_SAVE_FAILED };
  }
}

export async function createNote(body: string): Promise<SaveNoteResult> {
  if (body.trim().length > NOTE_MAX_LENGTH) return { ok: false, error: NOTE_TOO_LONG };
  return send("/api/notes", { method: "POST", body: JSON.stringify({ body }) });
}

export async function putNoteBody(id: string, body: string) {
  const result = await send(`/api/notes/${id}`, {
    method: "PUT",
    body: JSON.stringify({ body }),
    keepalive: body.length < KEEPALIVE_LIMIT,
  });
  return result.ok;
}
