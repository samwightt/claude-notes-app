import { createHttpOcr } from "./http";
import type { OcrClient } from "./types";

export type { OcrClient, OcrLine, OcrResult } from "./types";

let instance: OcrClient | undefined;

export function getOcr(): OcrClient {
  if (!instance) {
    const url = process.env.OCR_URL;
    if (!url) throw new Error("OCR_URL is not set");
    instance = createHttpOcr({ url });
  }
  return instance;
}

export function setOcr(ocr: OcrClient) {
  instance = ocr;
}
