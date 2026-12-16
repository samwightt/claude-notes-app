import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { responseMessage, sendJson } from "./send-json.js";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe("sendJson", () => {
  it("sends the body as JSON and returns the parsed response", async () => {
    fetchMock.mockResolvedValue(new Response('{"id":"1"}', { status: 201 }));
    expect(await sendJson("/x", { method: "POST", body: { a: 1 } })).toEqual({
      ok: true,
      status: 201,
      data: { id: "1" },
    });
    expect(fetchMock).toHaveBeenCalledWith("/x", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"a":1}',
    });
  });

  it("sends no body or content type when none is given", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await sendJson("/x", { method: "POST" });
    expect(fetchMock).toHaveBeenCalledWith("/x", { method: "POST" });
  });

  it("supports PATCH", async () => {
    fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));
    await sendJson("/x", { method: "PATCH", body: { a: 1 } });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ method: "PATCH" });
  });

  it("passes keepalive only when given", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await sendJson("/x", { method: "PUT", body: {}, keepalive: false });
    expect(fetchMock.mock.calls[0]![1]).toMatchObject({ keepalive: false });
  });

  it("reports a non-ok status with its body, tolerating a body that is not JSON", async () => {
    fetchMock.mockResolvedValue(new Response("nope", { status: 400 }));
    expect(await sendJson("/x", { method: "POST", body: {} })).toEqual({
      ok: false,
      status: 400,
      data: null,
    });
  });

  it("reports a network error with no status", async () => {
    fetchMock.mockRejectedValue(new TypeError("offline"));
    expect(await sendJson("/x", { method: "POST", body: {} })).toEqual({
      ok: false,
      status: null,
      data: null,
    });
  });
});

describe("responseMessage", () => {
  it("reads a string message from an error body", () => {
    expect(responseMessage({ message: "Sign in" })).toBe("Sign in");
    expect(responseMessage({ message: 5 })).toBeNull();
    expect(responseMessage(null)).toBeNull();
  });
});
