import { describe, expect, it } from "vite-plus/test";
import {
  groupByYear,
  localDay,
  localYear,
  monthDays,
  parseMemoryParams,
  yearsAgoLabel,
} from "./on-this-day";

const params = (query: string) => parseMemoryParams(new URLSearchParams(query));

describe("parseMemoryParams", () => {
  it("reads the offset and field and falls back to UTC and uploaded", () => {
    expect(params("tz=330&field=taken")).toEqual({ tz: 330, field: "taken" });
    expect(params("")).toEqual({ tz: 0, field: "uploaded" });
    expect(params("tz=9999&field=changed")).toEqual({ tz: 0, field: "uploaded" });
    expect(params("tz=abc")).toEqual({ tz: 0, field: "uploaded" });
  });
});

describe("localDay", () => {
  it("is the viewer's calendar day, which can differ from UTC", () => {
    const now = new Date("2026-12-16T23:30:00Z");
    expect(localDay(now, 0)).toEqual({ year: 2026, month: 12, day: 16 });
    expect(localDay(now, 120)).toEqual({ year: 2026, month: 12, day: 17 });
    expect(localDay(now, -300)).toEqual({ year: 2026, month: 12, day: 16 });
    expect(localDay(new Date("2026-12-31T23:00:00Z"), 120)).toEqual({
      year: 2027,
      month: 1,
      day: 1,
    });
  });
});

describe("monthDays", () => {
  it("is just today's month and day", () => {
    expect(monthDays({ year: 2026, month: 3, day: 5 })).toEqual(["03-05"]);
  });

  it("shows February 29 items on February 28 in a non-leap year only", () => {
    expect(monthDays({ year: 2027, month: 2, day: 28 })).toEqual(["02-28", "02-29"]);
    expect(monthDays({ year: 2028, month: 2, day: 28 })).toEqual(["02-28"]);
    expect(monthDays({ year: 2100, month: 2, day: 28 })).toEqual(["02-28", "02-29"]);
    expect(monthDays({ year: 2028, month: 2, day: 29 })).toEqual(["02-29"]);
  });
});

describe("yearsAgoLabel", () => {
  it("is singular for one year", () => {
    expect(yearsAgoLabel(1)).toBe("1 year ago");
    expect(yearsAgoLabel(3)).toBe("3 years ago");
  });
});

describe("groupByYear", () => {
  it("groups by local year, nearest year first, keeping each group's order", () => {
    const rows = [
      { id: "a", date: new Date("2025-12-16T10:00:00Z") },
      { id: "b", date: new Date("2023-12-16T10:00:00Z") },
      { id: "c", date: new Date("2025-12-16T08:00:00Z") },
    ];
    const groups = groupByYear(rows, 2026, 0);
    expect(groups.map((g) => [g.label, g.items.map((r) => r.id)])).toEqual([
      ["1 year ago", ["a", "c"]],
      ["3 years ago", ["b"]],
    ]);
  });

  it("uses the viewer's offset to pick the year", () => {
    expect(localYear(new Date("2025-12-31T23:00:00Z"), 120)).toBe(2026);
    expect(localYear(new Date("2025-12-31T23:00:00Z"), 0)).toBe(2025);
  });
});
