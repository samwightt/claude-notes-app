import { error } from "@sveltejs/kit";
import { GroupError } from "./groups";

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== "object" || Array.isArray(body)) error(400, "Send a JSON object.");
  return body as Record<string, unknown>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function asId(value: unknown, name: string) {
  if (typeof value !== "string" || !value) error(400, `${name} is required.`);
  if (!UUID.test(value)) error(400, `${name} must be a UUID.`);
  return value;
}

export function asPosition(value: unknown, required = false) {
  if (value === undefined && !required) return undefined;
  if (!Number.isInteger(value)) error(400, "position must be an integer.");
  return value as number;
}

export async function mapGroupErrors<T>(run: () => Promise<T>) {
  try {
    return await run();
  } catch (e: unknown) {
    if (e instanceof GroupError) error(e.status, e.message);
    throw e;
  }
}
