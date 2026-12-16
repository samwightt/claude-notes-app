import * as v from "valibot";

export const DENSITIES = ["compact", "comfortable", "large"] as const;
export type Density = (typeof DENSITIES)[number];

export const DEFAULT_DENSITY: Density = "comfortable";

export const DENSITY_LABELS: Record<Density, string> = {
  compact: "Compact",
  comfortable: "Comfortable",
  large: "Large",
};

export const densitySchema = v.object({
  density: v.picklist(DENSITIES, "Choose Compact, Comfortable or Large"),
});

export function parseDensity(value: unknown): Density {
  return DENSITIES.find((density) => density === value) ?? DEFAULT_DENSITY;
}

export function nextDensity(density: Density): Density {
  return DENSITIES[(DENSITIES.indexOf(density) + 1) % DENSITIES.length];
}
