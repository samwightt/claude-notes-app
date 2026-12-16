import { formatDate } from "./format-date.js";

export type PasskeyRow = {
  id: string;
  name: string | null;
  createdAt: string | null;
  deviceType: string;
  backedUp: boolean;
};

type Result = { error?: { message?: string } | null } | null | undefined;

export type PasskeyClient = {
  add: (name: string) => Promise<Result>;
  rename: (id: string, name: string) => Promise<Result>;
  remove: (id: string) => Promise<Result>;
};

export function describePasskey(row: PasskeyRow) {
  const device = row.deviceType === "multiDevice" ? "Synced passkey" : "Device-bound passkey";
  return `${device}, ${row.backedUp ? "backed up" : "not backed up"}`;
}

export function formatCreated(iso: string | null) {
  if (!iso) return "Unknown date";
  return formatDate("day", iso, { locale: "en", timeZone: "UTC" });
}

type Outcome = { data?: unknown; error?: { message?: string } | null } | null | undefined;

export function requireData(res: Outcome, fallback: string): Result {
  if (res?.error) return res;
  if (!res?.data) return { error: { message: fallback } };
  return res;
}
