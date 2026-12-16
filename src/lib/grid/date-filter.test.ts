import { describe, expect, it } from "vite-plus/test";
import { dateFilterQuery, hasDateRange, parseDateFilter } from "./date-filter";

const parse = (query: string) => parseDateFilter(new URLSearchParams(query));

describe("parseDateFilter", () => {
  it("defaults to newest by upload with no range", () => {
    expect(parse("")).toEqual({ field: "uploaded", sort: "newest", from: null, to: null });
  });

  it("reads field, sort and an inclusive day range", () => {
    expect(parse("field=changed&sort=oldest&from=2026-03-01&to=2026-03-02")).toEqual({
      field: "changed",
      sort: "oldest",
      from: new Date("2026-03-01T00:00:00Z"),
      to: new Date("2026-03-03T00:00:00Z"),
    });
  });

  it("accepts a single open end", () => {
    expect(parse("to=2026-03-02")).toMatchObject({
      from: null,
      to: new Date("2026-03-03T00:00:00Z"),
    });
    expect(parse("from=2026-03-02")).toMatchObject({
      from: new Date("2026-03-02T00:00:00Z"),
      to: null,
    });
  });

  it("uses the viewer's local day when tz is given", () => {
    expect(parse("from=2026-03-01&to=2026-03-01&tz=-300")).toMatchObject({
      from: new Date("2026-03-01T05:00:00Z"),
      to: new Date("2026-03-02T05:00:00Z"),
    });
    expect(parse("from=2026-03-01&tz=540").from).toEqual(new Date("2026-02-28T15:00:00Z"));
  });

  it("ignores years outside a safe range", () => {
    expect(parse("from=0000-01-01&to=9999-12-31")).toMatchObject({ from: null, to: null });
  });

  it("falls back to defaults for invalid values", () => {
    expect(parse("field=nope&sort=sideways&from=yesterday&to=2026-02-31&tz=99999")).toEqual({
      field: "uploaded",
      sort: "newest",
      from: null,
      to: null,
    });
  });
});

describe("dateFilterQuery", () => {
  const query = (raw: string) => dateFilterQuery(new URLSearchParams(raw)).toString();

  it("keeps only valid, non-default params", () => {
    expect(query("page=3&field=changed&sort=oldest&from=2026-03-01&tz=-300")).toBe(
      "field=changed&sort=oldest&from=2026-03-01&tz=-300",
    );
    expect(query("field=uploaded&sort=newest")).toBe("");
    expect(query("field=nope&from=bad&to=9999-01-01&tz=1")).toBe("");
  });

  it("drops tz when there is no range", () => {
    expect(query("tz=-300&sort=oldest")).toBe("sort=oldest");
  });
});

describe("hasDateRange", () => {
  it("is true only for a valid from or to", () => {
    expect(hasDateRange(new URLSearchParams("from=2026-03-01"))).toBe(true);
    expect(hasDateRange(new URLSearchParams("to=2026-03-01&tag=x"))).toBe(true);
    expect(hasDateRange(new URLSearchParams("sort=oldest&from=bad"))).toBe(false);
  });
});
