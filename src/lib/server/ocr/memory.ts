import type { OcrClient, OcrResult } from "./types";

export function createMemoryOcr(
  respond: (image: Uint8Array) => string = () => "",
): OcrClient & { calls: Uint8Array[] } {
  const calls: Uint8Array[] = [];
  return {
    calls,
    async recognize(image) {
      calls.push(image);
      const text = respond(image);
      const lines = text ? text.split("\n").map((line) => ({ text: line, confidence: 1 })) : [];
      const result: OcrResult = { text, lines };
      return result;
    },
  };
}
