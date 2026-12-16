export const NOTE_SAVE_FAILED = "Could not save the note";

export type SaveNoteResult = { ok: true } | { ok: false; error: string };

export async function saveNoteRequest(body: string): Promise<SaveNoteResult> {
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
