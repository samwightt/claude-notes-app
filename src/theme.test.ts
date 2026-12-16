import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vite-plus/test";

const css = readFileSync("src/app.css", "utf8");

const blockBody = (selector: string) => {
  const start = css.indexOf(selector);
  if (start < 0) throw new Error(`missing ${selector}`);
  const open = css.indexOf("{", start);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    if (css[i] === "{") depth++;
    if (css[i] === "}" && --depth === 0) return css.slice(open + 1, i);
  }
  throw new Error("unbalanced");
};

const vars = (body: string) =>
  Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

const dark = vars(blockBody(":root {"));
const light = vars(blockBody(':root[data-theme="light"]'));
const auto = vars(blockBody(":root:not([data-theme"));

const layout = new Set([
  "--touch-target",
  "--font-sans",
  "--font-size",
  "--font-size-large",
  "--radius",
]);
const isLayout = (name: string) =>
  layout.has(name) ||
  name.startsWith("--space-") ||
  name.startsWith("--duration-") ||
  name === "--ease";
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
  it("defines the same variable names in dark, light and auto-light", () => {
    expect(themed(light)).toEqual(themed(dark));
    expect(themed(auto)).toEqual(themed(dark));
  });

  it("sets color-scheme per theme and only auto-applies light when no theme is forced", () => {
    expect(dark["color-scheme"] ?? css.match(/:root \{[^}]*color-scheme: dark/)?.[0]).toBeTruthy();
    expect(css).toContain(':root:not([data-theme="dark"]):not([data-theme="light"])');
    expect(blockBody(':root[data-theme="light"]')).toContain("color-scheme: light");
  });

  it("uses identical values for the explicit and automatic light themes", () => {
    expect(auto).toEqual(light);
  });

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
