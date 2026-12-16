import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const css = readFileSync("src/app.css", "utf8");

const rootBody = css.slice(css.indexOf(":root {\n  --font-sans"));
const declarations = Object.fromEntries(
  [...rootBody.slice(0, rootBody.indexOf("\n}")).matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [
    m[1],
    m[2].trim(),
  ]),
);

const pick = (value: string, side: 0 | 1) =>
  value.replace(
    /light-dark\(\s*([^,()]+(?:\([^)]*\))?)\s*,\s*([^()]+(?:\([^)]*\))?)\)/g,
    (_, l, d) => (side === 0 ? l.trim() : d.trim()),
  );

const resolve = (side: 0 | 1) =>
  Object.fromEntries(Object.entries(declarations).map(([k, v]) => [k, pick(v, side)]));

const layout = new Set([
  "--touch-target",
  "--font-sans",
  "--font-size",
  "--font-size-large",
  "--radius",
]);
const isLayout = (name: string) => layout.has(name) || name.startsWith("--space-");
const themed = (v: Record<string, string>) =>
  Object.keys(v)
    .filter((n) => !isLayout(n))
    .sort();

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const stops = (gradient: string) => gradient.match(/#[0-9a-f]{6}/gi) ?? [];

describe("theme tokens", () => {
  const minContrast = (t: Record<string, string>) => {
    const ratios: number[] = [];
    for (const bg of ["--color-page", "--color-surface", "--color-surface-raised"]) {
      for (const fg of ["--color-text", "--color-text-muted", "--color-accent", "--color-error"]) {
        ratios.push(contrast(t[fg], t[bg]));
      }
    }
    for (const stop of stops(t["--gradient-button"])) {
      ratios.push(contrast(t["--color-accent-contrast"], stop));
    }
    for (const stop of stops(t["--gradient-bar"])) {
      ratios.push(contrast(t["--color-text"], stop));
    }
    return Math.min(...ratios);
  };

  it("meets WCAG AA contrast in the dark theme", () => {
    expect(minContrast(dark)).toBeGreaterThanOrEqual(4.5);
  });

  it("meets WCAG AA contrast in the light theme", () => {
    expect(minContrast(light)).toBeGreaterThanOrEqual(4.5);
  });
});

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.(svelte|css|html)$/.test(f) ? [p] : [];
  });

describe("hardcoded colors", () => {
  it("only appear in app.css", () => {
    const pattern = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/;
    const offenders = walk("src")
      .filter((f) => f !== join("src", "app.css"))
      .filter((f) => pattern.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("shadow tokens", () => {
  it("are used whole, not as part of a longer box-shadow", () => {
    const offenders = walk("src").filter((f) =>
      /box-shadow:[^;]*\S\s+var\(--shadow-/.test(readFileSync(f, "utf8")),
    );
    expect(offenders).toEqual([]);
  });
});

describe("theme resolution", () => {
  it("resolves distinct light and dark values from each light-dark() token", () => {
    expect(light["--color-page"]).toBe("#d4d7db");
    expect(dark["--color-page"]).toBe("#2b2d31");
    expect(stops(light["--gradient-bar"])).toEqual(["#f6f7f8", "#d9dce0"]);
    expect(stops(dark["--gradient-bar"])).toEqual(["#4d5157", "#3a3d42"]);
  });

  it("gives every themed color different light and dark values, except the fixed ones", () => {
    const fixed = new Set(["--color-accent-contrast", "--gradient-button"]);
    const same = Object.keys(declarations).filter(
      (n) => /^--(color|gradient|shadow)-/.test(n) && !fixed.has(n) && light[n] === dark[n],
    );
    expect(same).toEqual([]);
  });
});
