import * as v from "valibot";

export const dateFields = ["uploaded", "changed", "taken"] as const;
export type DateField = (typeof dateFields)[number];
export type DateSort = "newest" | "oldest";

export interface DateFilter {
  field: DateField;
  sort: DateSort;
  from: Date | null;
  to: Date | null;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const day = v.pipe(
  v.string(),
  v.regex(/^(19|20|21)\d{2}-\d{2}-\d{2}$/),
  v.check((value) => {
    const time = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value);
  }),
);
const field = v.picklist(dateFields);
const sort = v.picklist(["newest", "oldest"]);
const offset = v.pipe(
  v.string(),
  v.regex(/^-?\d{1,4}$/),
  v.transform(Number),
  v.minValue(-840),
  v.maxValue(840),
);

function parseOr<T>(schema: v.GenericSchema<string, T>, raw: string | null): T | null {
  const result = v.safeParse(schema, raw);
  return result.success ? result.output : null;
}

/**
 * Reads the date filter from URL params. `from` and `to` are calendar days;
 * `tz` is the viewer's offset from UTC in minutes (east positive) so a day is
 * the viewer's local day. Anything invalid falls back to its default.
 */
export function parseDateFilter(params: URLSearchParams): DateFilter {
  const tz = parseOr(offset, params.get("tz")) ?? 0;
  const startOf = (value: string) => new Date(Date.parse(`${value}T00:00:00Z`) - tz * MINUTE_MS);
  const from = parseOr(day, params.get("from"));
  const to = parseOr(day, params.get("to"));
  return {
    field: parseOr(field, params.get("field")) ?? "uploaded",
    sort: parseOr(sort, params.get("sort")) ?? "newest",
    from: from ? startOf(from) : null,
    to: to ? new Date(startOf(to).getTime() + DAY_MS) : null,
  };
}

/** The valid, non-default filter params of a URL, as the board links should carry them. */
export function dateFilterQuery(params: URLSearchParams): URLSearchParams {
  const query = new URLSearchParams();
  const fieldValue = parseOr(field, params.get("field"));
  if (fieldValue && fieldValue !== "uploaded") query.set("field", fieldValue);
  const sortValue = parseOr(sort, params.get("sort"));
  if (sortValue && sortValue !== "newest") query.set("sort", sortValue);
  const from = parseOr(day, params.get("from"));
  const to = parseOr(day, params.get("to"));
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const tz = parseOr(offset, params.get("tz"));
  if ((from || to) && tz) query.set("tz", String(tz));
  return query;
}

export const dateFilterKeys = ["field", "sort", "from", "to", "tz"] as const;

export function hasDateRange(params: URLSearchParams) {
  const query = dateFilterQuery(params);
  return query.has("from") || query.has("to");
}
