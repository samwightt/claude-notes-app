import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { saveLinkRequest } from "./client.js";

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe("saveLinkRequest", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("posts the url as JSON to /api/links", async () => {
    fetchMock.mockResolvedValue(reply({ id: "1", queued: true }, 201));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: true,
      message: "Link saved",
    });
    const [target, init] = fetchMock.mock.calls[0] ?? [];
    expect(target).toBe("/api/links");
    expect(JSON.parse((init as RequestInit).body as string)).toEqual({ url: "https://a.example" });
  });

  it("says so when the preview could not be queued", async () => {
    fetchMock.mockResolvedValue(reply({ id: "1", queued: false }, 201));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: true,
      message: "Saved, but the preview could not be queued",
    });
  });

  it("returns the validation message from a 400", async () => {
    fetchMock.mockResolvedValue(reply({ message: "Enter an http or https URL" }, 400));
    expect(await saveLinkRequest("ftp://x")).toEqual({
      ok: false,
      error: "Enter an http or https URL",
    });
  });

  it("falls back to the generic error for other failures", async () => {
    fetchMock.mockResolvedValue(reply({ message: "Sign in to save links." }, 401));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: false,
      error: "Sign in to save links.",
    });
    fetchMock.mockResolvedValue(reply({ message: "Internal Error" }, 500));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: false,
      error: "Could not save the link",
    });
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: false,
      error: "Could not save the link",
    });
  });
});
