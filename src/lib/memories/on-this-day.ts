import * as v from "valibot";

export const memoryFields = ["uploaded", "taken"] as const;
export type MemoryField = (typeof memoryFields)[number];

const MINUTE_MS = 60_000;

const offset = v.pipe(
  v.string(),
  v.regex(/^-?\d{1,4}$/),
  v.transform(Number),
  v.minValue(-840),
  v.maxValue(840),
);

export function parseMemoryParams(params: URLSearchParams) {
  const tz = v.safeParse(offset, params.get("tz"));
  const field = v.safeParse(v.picklist(memoryFields), params.get("field"));
  return {
    tz: tz.success ? tz.output : 0,
    field: field.success ? field.output : ("uploaded" as MemoryField),
  };
}

export type LocalDay = { year: number; month: number; day: number };

export function localDay(now: Date, tz: number): LocalDay {
  const local = new Date(now.getTime() + tz * MINUTE_MS);
  return { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1, day: local.getUTCDate() };
}

const isLeap = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
const pad = (n: number) => String(n).padStart(2, "0");

export function monthDays({ year, month, day }: LocalDay) {
  const days = [`${pad(month)}-${pad(day)}`];
  if (month === 2 && day === 28 && !isLeap(year)) days.push("02-29");
  return days;
}

export function localYear(date: Date, tz: number) {
  return new Date(date.getTime() + tz * MINUTE_MS).getUTCFullYear();
}

export function yearsAgoLabel(years: number) {
  return years === 1 ? "1 year ago" : `${years} years ago`;
}

export function groupByYear<T extends { date: Date }>(rows: T[], currentYear: number, tz: number) {
  const groups: { yearsAgo: number; label: string; items: T[] }[] = [];
  for (const row of rows) {
    const yearsAgo = currentYear - localYear(row.date, tz);
    let group = groups.find((g) => g.yearsAgo === yearsAgo);
    if (!group) {
      group = { yearsAgo, label: yearsAgoLabel(yearsAgo), items: [] };
      groups.push(group);
    }
    group.items.push(row);
  }
  return groups.sort((a, b) => a.yearsAgo - b.yearsAgo);
}
