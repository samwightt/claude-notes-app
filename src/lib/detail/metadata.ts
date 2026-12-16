export type DateSource = "captured" | "file" | "uploaded";

export const dateSourceLabel: Record<DateSource, string> = {
  captured: "Captured (EXIF)",
  file: "File date",
  uploaded: "Uploaded",
};

export function resolveDate(item: {
  capturedAt: Date | null;
  fileLastModified: Date | null;
  createdAt: Date;
}): { date: Date; source: DateSource } {
  if (item.capturedAt) return { date: item.capturedAt, source: "captured" };
  if (item.fileLastModified) return { date: item.fileLastModified, source: "file" };
  return { date: item.createdAt, source: "uploaded" };
}

export function formatCamera(make: string | null, model: string | null) {
  if (!make) return model;
  if (!model) return make;
  return model.toLowerCase().startsWith(make.toLowerCase()) ? model : `${make} ${model}`;
}

export function formatLocation(latitude: number | null, longitude: number | null) {
  if (latitude === null || longitude === null) return null;
  const lat = `${Math.abs(latitude).toFixed(5)}° ${latitude >= 0 ? "N" : "S"}`;
  const lon = `${Math.abs(longitude).toFixed(5)}° ${longitude >= 0 ? "E" : "W"}`;
  return `${lat}, ${lon}`;
}

export function formatBytes(bytes: number | null) {
  if (bytes === null) return null;
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value < 10 ? value.toFixed(1) : Math.round(value)} ${units[unit]}`;
}
