import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createNote, putNoteBody } from "./client.js";
import { NOTE_MAX_LENGTH } from "./limits.js";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("createNote", () => {
  it("posts the body as JSON to /api/notes", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 201 }));
    expect(await createNote("hello")).toEqual({ ok: true, message: "Note saved" });
    expect(fetchMock).toHaveBeenCalledWith("/api/notes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "hello" }),
    });
  });

  it("reports a rejected or failed request", async () => {
    const failed = { ok: false, error: "Could not save the note" };
    fetchMock.mockResolvedValue(new Response("{}", { status: 400 }));
    expect(await createNote("x")).toEqual(failed);
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await createNote("x")).toEqual(failed);
  });

  it("refuses an oversized note without sending it", async () => {
    expect(await createNote("x".repeat(NOTE_MAX_LENGTH + 1))).toEqual({
      ok: false,
      error: "Too long for a note (max 100,000 characters)",
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("putNoteBody", () => {
  it("PUTs the text as JSON with keepalive and reports success", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    expect(await putNoteBody("n1", "hi")).toBe(true);
    expect(fetchMock).toHaveBeenCalledWith("/api/notes/n1", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ body: "hi" }),
      keepalive: true,
    });
  });

  it("turns keepalive off for large bodies", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await putNoteBody("n1", "x".repeat(20_000));
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ keepalive: false });
  });

  it("reports failure for error responses and network errors", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 500 }));
    expect(await putNoteBody("n1", "hi")).toBe(false);
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await putNoteBody("n1", "hi")).toBe(false);
  });
});
