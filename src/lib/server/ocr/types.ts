export interface OcrLine {
  text: string;
  confidence: number;
}

export interface OcrResult {
  text: string;
  lines: OcrLine[];
}

export interface OcrClient {
  recognize(image: Uint8Array): Promise<OcrResult>;
}
