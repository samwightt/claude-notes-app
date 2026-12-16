import { describe, expect, it } from "vite-plus/test";
import { DEFAULT_DENSITY, DENSITIES, nextDensity, parseDensity } from "./density";

describe("density", () => {
  it("cycles through every density and wraps around", () => {
    expect(nextDensity("compact")).toBe("comfortable");
    expect(nextDensity("comfortable")).toBe("large");
    expect(nextDensity("large")).toBe("compact");
    expect(DENSITIES).toHaveLength(3);
  });

  it("falls back to comfortable for unknown values", () => {
    expect(parseDensity("large")).toBe("large");
    expect(parseDensity("huge")).toBe(DEFAULT_DENSITY);
    expect(parseDensity(undefined)).toBe("comfortable");
  });
});
