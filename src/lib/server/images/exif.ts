import exifr from "exifr";

export type ImageMetadata = {
  capturedAt: Date | null;
  latitude: number | null;
  longitude: number | null;
  cameraMake: string | null;
  cameraModel: string | null;
};

export const emptyImageMetadata: ImageMetadata = {
  capturedAt: null,
  latitude: null,
  longitude: null,
  cameraMake: null,
  cameraModel: null,
};

function cleanString(value: unknown) {
  if (typeof value !== "string") return null;
  const trimmed = value.replace(/\0/g, "").trim();
  return trimmed === "" ? null : trimmed;
}

function cleanCoordinate(value: unknown, limit: number) {
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit) return null;
  return value;
}

function parseExifDate(value: unknown, offset: unknown) {
  if (typeof value !== "string") return null;
  const match = /^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const zone =
    typeof offset === "string" && /^[+-]\d{2}:\d{2}$/.test(offset.trim()) ? offset.trim() : "Z";
  const date = new Date(
    `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}${zone}`,
  );
  return Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1900 ? null : date;
}

export async function extractImageMetadata(
  input: Uint8Array | ArrayBuffer | Buffer,
): Promise<ImageMetadata> {
  let tags: Record<string, unknown> | undefined;
  try {
    tags = await exifr.parse(input, {
      tiff: true,
      exif: true,
      gps: true,
      ifd1: false,
      xmp: false,
      icc: false,
      iptc: false,
      reviveValues: false,
      translateValues: false,
      mergeOutput: true,
    });
  } catch {
    return { ...emptyImageMetadata };
  }
  if (!tags) return { ...emptyImageMetadata };

  const latitude = cleanCoordinate(tags.latitude, 90);
  const longitude = cleanCoordinate(tags.longitude, 180);
  const hasLocation = latitude !== null && longitude !== null;

  return {
    capturedAt: tags.DateTimeOriginal
      ? parseExifDate(tags.DateTimeOriginal, tags.OffsetTimeOriginal)
      : parseExifDate(tags.CreateDate, tags.OffsetTimeDigitized),
    latitude: hasLocation ? latitude : null,
    longitude: hasLocation ? longitude : null,
    cameraMake: cleanString(tags.Make),
    cameraModel: cleanString(tags.Model),
  };
}
