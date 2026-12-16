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
