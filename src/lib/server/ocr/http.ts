import * as v from "valibot";
import { DEFAULT_OCR_TIMEOUT_MS } from "../config";
import type { OcrClient } from "./types";

export interface HttpOcrConfig {
  url: string;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

const ocrResultSchema = v.object({
  text: v.string(),
  lines: v.array(v.object({ text: v.string(), confidence: v.number() })),
});

export function createHttpOcr(config: HttpOcrConfig): OcrClient {
  const endpoint = new URL("ocr", config.url.endsWith("/") ? config.url : `${config.url}/`);
  const doFetch = config.fetch ?? fetch;
  const timeoutMs = config.timeoutMs ?? DEFAULT_OCR_TIMEOUT_MS;
  return {
    async recognize(image) {
      const res = await doFetch(endpoint, {
        method: "POST",
        body: image as BodyInit,
        headers: { "content-type": "application/octet-stream" },
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        throw new Error(`OCR service responded ${res.status}: ${await res.text()}`);
      }
      let payload: unknown;
      try {
        payload = await res.json();
      } catch {
        throw new Error("OCR service returned a response that is not valid JSON");
      }
      const parsed = v.safeParse(ocrResultSchema, payload);
      if (!parsed.success) {
        throw new Error(
          `OCR service returned an unexpected response: ${parsed.issues[0].message} at ${v.getDotPath(parsed.issues[0]) ?? "root"}`,
        );
      }
      return parsed.output;
    },
  };
}
