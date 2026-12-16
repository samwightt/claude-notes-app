import { describe, expect, it } from "vite-plus/test";
import { datePresets, describeRange, localDay } from "./date-presets";

const range = (id: string, today: string) => datePresets.find((p) => p.id === id)!.range(today);

describe("date presets", () => {
  it("fills ranges ending today", () => {
    expect(range("today", "2026-03-10")).toEqual({ from: "2026-03-10", to: "2026-03-10" });
    expect(range("week", "2026-03-10")).toEqual({ from: "2026-03-04", to: "2026-03-10" });
    expect(range("month", "2026-03-10")).toEqual({ from: "2026-02-09", to: "2026-03-10" });
    expect(range("year", "2026-03-10")).toEqual({ from: "2026-01-01", to: "2026-03-10" });
  });

  it("crosses month and year boundaries", () => {
    expect(range("week", "2026-01-03").from).toBe("2025-12-28");
  });

  it("computes the local day from the offset", () => {
    const now = new Date("2026-03-10T02:00:00Z");
    expect(localDay(now, -300)).toBe("2026-03-09");
    expect(localDay(now, 540)).toBe("2026-03-10");
  });

  it("describes ranges", () => {
    expect(describeRange("changed", "2026-03-01", "2026-03-05")).toBe(
      "Changed 2026-03-01 to 2026-03-05",
    );
    expect(describeRange("uploaded", "2026-03-01", "2026-03-01")).toBe("Uploaded 2026-03-01");
    expect(describeRange("taken", "2026-03-01", null)).toBe("Taken since 2026-03-01");
    expect(describeRange("taken", null, "2026-03-01")).toBe("Taken until 2026-03-01");
    expect(describeRange("taken", null, null)).toBeNull();
  });
});
