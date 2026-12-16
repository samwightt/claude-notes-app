import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { NOTE_MAX_LENGTH } from "./excerpt.js";
import { saveNoteRequest } from "./client.js";

describe("saveNoteRequest", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("posts the body as JSON to /api/notes", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 201 }));
    expect(await saveNoteRequest("hello")).toEqual({ ok: true });
    const [target, init] = fetchMock.mock.calls[0] ?? [];
    expect(target).toBe("/api/notes");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ body: "hello" });
  });

  it("reports a rejected or failed request", async () => {
    const failed = { ok: false, error: "Could not save the note" };
    fetchMock.mockResolvedValue(new Response("{}", { status: 400 }));
    expect(await saveNoteRequest("x")).toEqual(failed);
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await saveNoteRequest("x")).toEqual(failed);
  });

  it("refuses an oversized note without sending it", async () => {
    const result = await saveNoteRequest("x".repeat(NOTE_MAX_LENGTH + 1));
    expect(result).toEqual({
      ok: false,
      error: "Too long for a note (max 100,000 characters)",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
