import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";

vi.mock("$app/forms", () => ({
  deserialize: (text: string) => JSON.parse(text) as unknown,
}));

const { saveLinkRequest } = await import("./client.js");

const action = (body: unknown) => new Response(JSON.stringify(body));

describe("saveLinkRequest", () => {
  const fetchMock = vi.fn<typeof fetch>();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it("posts the url to the addLink action", async () => {
    fetchMock.mockResolvedValue(action({ type: "success", status: 200, data: {} }));
    expect(await saveLinkRequest("https://a.example")).toEqual({ ok: true, message: undefined });
    const [target, init] = fetchMock.mock.calls[0] ?? [];
    expect(target).toBe("/?/addLink");
    expect(((init as RequestInit).body as FormData).get("url")).toBe("https://a.example");
  });

  it("passes on the server message", async () => {
    fetchMock.mockResolvedValue(
      action({ type: "success", status: 200, data: { form: { message: "Saved, but late" } } }),
    );
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: true,
      message: "Saved, but late",
    });
  });

  it("returns the field error from a failure", async () => {
    const data = { form: { errors: { url: ["Enter an http or https URL"] } } };
    fetchMock.mockResolvedValue(action({ type: "failure", status: 400, data }));
    expect(await saveLinkRequest("ftp://x")).toEqual({
      ok: false,
      error: "Enter an http or https URL",
    });
  });

  it("falls back to a generic error when the request fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    expect(await saveLinkRequest("https://a.example")).toEqual({
      ok: false,
      error: "Could not save the link",
    });
  });
});
