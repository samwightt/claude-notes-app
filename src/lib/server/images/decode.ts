import decodeHeic from "heic-decode";
import sharp from "sharp";

export const MAX_INPUT_PIXELS = 100_000_000;
export const MAX_HEIC_PIXELS = 40_000_000;

const HEIC_TYPES = new Set(["image/heic", "image/heif"]);

export function needsDisplayCopy(mimeType: string | null | undefined) {
  return mimeType != null && HEIC_TYPES.has(mimeType);
}

export async function prepareImage(
  bytes: Uint8Array,
  mimeType: string | null | undefined,
  maxHeicPixels = MAX_HEIC_PIXELS,
) {
  if (!needsDisplayCopy(mimeType)) {
    return () => sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).rotate();
  }
  const declared = await sharp(bytes).metadata();
  if ((declared.width ?? 0) * (declared.height ?? 0) > maxHeicPixels) {
    throw new Error("HEIC image has too many pixels");
  }
  const { width, height, data } = await decodeHeic({ buffer: bytes });
  if (width * height > maxHeicPixels) throw new Error("HEIC image has too many pixels");
  const raw = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  return () => sharp(raw, { raw: { width, height, channels: 4 } });
}

export async function openImage(bytes: Uint8Array, mimeType: string | null | undefined) {
  return (await prepareImage(bytes, mimeType))();
}
