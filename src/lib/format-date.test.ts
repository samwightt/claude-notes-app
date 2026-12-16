import { describe, expect, it } from "vite-plus/test";
import { formatDate } from "./format-date";

const at = new Date(Date.UTC(2026, 11, 16, 15, 4));
const zone = { locale: "en-US", timeZone: "UTC" };

describe("formatDate", () => {
  it("formats the long, medium, day and time styles", () => {
    expect(formatDate("long", at, zone)).toBe("December 16, 2026 at 3:04 PM");
    expect(formatDate("medium", at, zone)).toBe("Dec 16, 2026, 3:04 PM");
    expect(formatDate("day", at, zone)).toBe("Dec 16, 2026");
    expect(formatDate("time", at, zone)).toBe("03:04 PM");
  });

  it("accepts ISO strings and timestamps", () => {
    expect(formatDate("day", "2026-12-16T15:04:00Z", zone)).toBe("Dec 16, 2026");
    expect(formatDate("day", at.getTime(), zone)).toBe("Dec 16, 2026");
  });

  it("respects the locale and time zone", () => {
    expect(formatDate("day", at, { locale: "de", timeZone: "UTC" })).toBe("16.12.2026");
    expect(formatDate("time", at, { locale: "en-US", timeZone: "Asia/Tokyo" })).toBe("12:04 AM");
  });
});
