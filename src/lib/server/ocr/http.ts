import type { OcrClient, OcrResult } from "./types";

export interface HttpOcrConfig {
  url: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

export function createHttpOcr(config: HttpOcrConfig): OcrClient {
  const endpoint = new URL("ocr", config.url.endsWith("/") ? config.url : `${config.url}/`);
  const doFetch = config.fetch ?? fetch;
  return {
    async recognize(image) {
      const res = await doFetch(endpoint, {
        method: "POST",
        body: image as BodyInit,
        headers: { "content-type": "application/octet-stream" },
        signal: AbortSignal.timeout(config.timeoutMs ?? 60_000),
      });
      if (!res.ok) {
        throw new Error(`OCR service responded ${res.status}: ${await res.text()}`);
      }
      return (await res.json()) as OcrResult;
    },
  };
}
