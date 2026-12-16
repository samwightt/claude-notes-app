import * as v from "valibot";

const uuidSchema = v.pipe(v.string(), v.uuid());

export function isUuid(value: unknown): value is string {
  return v.is(uuidSchema, value);
}

export function parseLastModified(value: unknown) {
  const parsed = typeof value === "string" ? Number(value) : value;
  if (typeof parsed !== "number" || !Number.isFinite(parsed) || parsed <= 0) return null;
  return Number.isNaN(new Date(parsed).getTime()) ? null : parsed;
}
