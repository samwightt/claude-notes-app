import { readFile } from "node:fs/promises";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createHttpOcr } from "./http";
import { createMemoryOcr } from "./memory";

const fixture = () => readFile(new URL("./fixtures/magpie-ocr-test.png", import.meta.url));

describe("memory ocr", () => {
  it("returns the configured text split into lines and records calls", async () => {
    const ocr = createMemoryOcr(() => "one\ntwo");
    const result = await ocr.recognize(new Uint8Array([1, 2]));
    expect(result.text).toBe("one\ntwo");
    expect(result.lines.map((line) => line.text)).toEqual(["one", "two"]);
    expect(ocr.calls).toHaveLength(1);
  });

  it("returns no lines by default", async () => {
    expect(await createMemoryOcr().recognize(new Uint8Array())).toEqual({ text: "", lines: [] });
  });
});

describe("http ocr", () => {
  it("posts the image bytes and parses the response", async () => {
    const fetchMock = vi.fn<typeof fetch>(
      async () =>
        new Response(JSON.stringify({ text: "hi", lines: [{ text: "hi", confidence: 0.9 }] })),
    );
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: fetchMock });
    const result = await ocr.recognize(new Uint8Array([9, 8]));
    expect(result.text).toBe("hi");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.href).toBe("http://ocr:8866/ocr");
    expect(init.method).toBe("POST");
    expect(init.body).toEqual(new Uint8Array([9, 8]));
  });

  it("throws with the status when the service fails", async () => {
    const fetchMock = vi.fn<typeof fetch>(async () => new Response("bad image", { status: 415 }));
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: fetchMock });
    await expect(ocr.recognize(new Uint8Array())).rejects.toThrow("415");
  });
});

describe("http ocr hardening", () => {
  const respond = (body: string) =>
    vi.fn<typeof fetch>(async () => new Response(body, { status: 200 }));

  it("rejects a response with the wrong shape", async () => {
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: respond('{"text":5,"lines":[]}') });
    await expect(ocr.recognize(new Uint8Array())).rejects.toThrow(/unexpected response.*text/);
  });

  it("rejects lines with a missing confidence", async () => {
    const body = JSON.stringify({ text: "a", lines: [{ text: "a" }] });
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: respond(body) });
    await expect(ocr.recognize(new Uint8Array())).rejects.toThrow(/unexpected response.*lines/);
  });

  it("rejects a body that is not JSON", async () => {
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: respond("<html>") });
    await expect(ocr.recognize(new Uint8Array())).rejects.toThrow("not valid JSON");
  });

  it("aborts when the service is slower than the timeout", async () => {
    const slow = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
        }),
    );
    const ocr = createHttpOcr({ url: "http://ocr:8866", fetch: slow, timeoutMs: 20 });
    await expect(ocr.recognize(new Uint8Array())).rejects.toThrow(/abort|timeout/i);
  });

  it("uses the configured timeout", async () => {
    const spy = vi.spyOn(AbortSignal, "timeout");
    const body = JSON.stringify({ text: "", lines: [] });
    await createHttpOcr({
      url: "http://ocr:8866",
      fetch: respond(body),
      timeoutMs: 1234,
    }).recognize(new Uint8Array());
    expect(spy).toHaveBeenCalledWith(1234);
    spy.mockRestore();
  });
});

describe.skipIf(!process.env.OCR_INTEGRATION)("http ocr against the OCR service", () => {
  it("reads the fixture image", async () => {
    const ocr = createHttpOcr({ url: process.env.OCR_URL ?? "http://localhost:8866" });
    const result = await ocr.recognize(await fixture());
    expect(result.text.toLowerCase()).toContain("magpie");
    expect(result.text).toContain("42");
  });
});

describe("getOcr", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("throws when OCR_URL is not configured", async () => {
    vi.resetModules();
    const { stubConfigEnv } = await import("../test-env");
    stubConfigEnv();
    const { getOcr } = await import("./index");
    expect(() => getOcr()).toThrow("OCR_URL is not set");
  });

  it("builds an http client from OCR_URL and reuses it", async () => {
    vi.resetModules();
    const { stubConfigEnv } = await import("../test-env");
    stubConfigEnv({ OCR_URL: "http://ocr:8866" });
    const { getOcr } = await import("./index");
    expect(getOcr()).toBe(getOcr());
  });
});
