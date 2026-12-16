import { describe, expect, it } from "vite-plus/test";
import { NOTE_MAX_LENGTH } from "./limits.js";
import { NOTE_PAYLOAD_HINT, parseNotePayload } from "./schema.js";

describe("parseNotePayload", () => {
  it("returns the trimmed body", () => {
    expect(parseNotePayload({ body: "  hello \n" })).toBe("hello");
  });

  it("rejects blank, oversized, missing and malformed payloads", () => {
    expect(parseNotePayload({ body: "  " })).toBeNull();
    expect(parseNotePayload({ body: "x".repeat(NOTE_MAX_LENGTH + 1) })).toBeNull();
    expect(parseNotePayload({})).toBeNull();
    expect(parseNotePayload(null)).toBeNull();
    expect(parseNotePayload({ body: 5 })).toBeNull();
  });

  it("describes the accepted shape", () => {
    expect(NOTE_PAYLOAD_HINT).toContain(String(NOTE_MAX_LENGTH));
  });
});
