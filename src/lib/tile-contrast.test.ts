import { readFileSync } from "node:fs";
import { describe, expect, it } from "vite-plus/test";

const css = readFileSync(new URL("../app.css", import.meta.url), "utf8");

function token(name: string, theme: 0 | 1) {
  const match = css.match(new RegExp(`--${name}: light-dark\\((#[0-9a-f]{6}), (#[0-9a-f]{6})\\)`));
  if (!match) throw new Error(`token ${name} is not a light-dark hex pair`);
  return match[1 + theme];
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const channel = parseInt(hex.slice(i, i + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

describe("grid tile focus ring contrast", () => {
  it.each([0, 1] as const)(
    "is at least 3:1 against the page and tile in theme %s (0 light, 1 dark)",
    (theme) => {
      const ring = token("color-accent", theme);
      expect(contrast(ring, token("color-page", theme))).toBeGreaterThanOrEqual(3);
      expect(contrast(ring, token("color-surface-raised", theme))).toBeGreaterThanOrEqual(3);
    },
  );
});
