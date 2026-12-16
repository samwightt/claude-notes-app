import type { DateField } from "./date-filter.js";

export type DateRange = { from: string; to: string };
export type DatePreset = { id: string; label: string; range: (today: string) => DateRange };

const DAY_MS = 24 * 60 * 60 * 1000;

export function localDay(now: Date, tzMinutesEast: number) {
  return new Date(now.getTime() + tzMinutesEast * 60_000).toISOString().slice(0, 10);
}

function daysBefore(day: string, days: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);
}

export const datePresets: DatePreset[] = [
  { id: "today", label: "Today", range: (today) => ({ from: today, to: today }) },
  {
    id: "week",
    label: "Last 7 days",
    range: (today) => ({ from: daysBefore(today, 6), to: today }),
  },
  {
    id: "month",
    label: "Last 30 days",
    range: (today) => ({ from: daysBefore(today, 29), to: today }),
  },
  {
    id: "year",
    label: "This year",
    range: (today) => ({ from: `${today.slice(0, 4)}-01-01`, to: today }),
  },
];

export const fieldLabels: Record<DateField, string> = {
  uploaded: "Uploaded",
  changed: "Changed",
  taken: "Taken",
};

export function describeRange(field: DateField, from: string | null, to: string | null) {
  const label = fieldLabels[field];
  if (from && to) return from === to ? `${label} ${from}` : `${label} ${from} to ${to}`;
  if (from) return `${label} since ${from}`;
  if (to) return `${label} until ${to}`;
  return null;
}
