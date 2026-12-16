import decodeHeic from "heic-decode";
import sharp from "sharp";

export const MAX_INPUT_PIXELS = 100_000_000;

const HEIC_TYPES = new Set(["image/heic", "image/heif"]);

export function needsDisplayCopy(mimeType: string | null | undefined) {
  return mimeType != null && HEIC_TYPES.has(mimeType);
}

export async function openImage(bytes: Uint8Array, mimeType: string | null | undefined) {
  if (!needsDisplayCopy(mimeType)) {
    return sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  }
  const { width, height, data } = await decodeHeic({ buffer: bytes });
  if (width * height > MAX_INPUT_PIXELS) throw new Error("HEIC image has too many pixels");
  return sharp(data, { raw: { width, height, channels: 4 } });
}
