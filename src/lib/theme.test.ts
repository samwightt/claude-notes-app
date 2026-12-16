import { describe, expect, it } from "vite-plus/test";
import {
  THEME_COLORS,
  nextTheme,
  parseTheme,
  renderThemedHtml,
  themeAttribute,
  themeColorMeta,
  themeSchema,
} from "./theme";
import * as v from "valibot";

describe("theme helpers", () => {
  it("parses known themes and falls back to device", () => {
    expect(parseTheme("light")).toBe("light");
    expect(parseTheme("dark")).toBe("dark");
    expect(parseTheme("sepia")).toBe("device");
    expect(parseTheme(undefined)).toBe("device");
  });

  it("cycles device, light, dark and wraps", () => {
    expect(nextTheme("device")).toBe("light");
    expect(nextTheme("light")).toBe("dark");
    expect(nextTheme("dark")).toBe("device");
  });

  it("omits the attribute for device and sets it for forced themes", () => {
    expect(themeAttribute("device")).toBe("");
    expect(themeAttribute("light")).toBe(' data-theme="light"');
    expect(themeAttribute("dark")).toBe(' data-theme="dark"');
  });

  it("emits media-aware theme-color metas only for device", () => {
    expect(themeColorMeta("device").match(/<meta/g)).toHaveLength(2);
    expect(themeColorMeta("device")).toContain("prefers-color-scheme: light");
    expect(themeColorMeta("dark")).toBe(`<meta name="theme-color" content="${THEME_COLORS.dark}">`);
    expect(themeColorMeta("light")).toBe(
      `<meta name="theme-color" content="${THEME_COLORS.light}">`,
    );
  });

  it("fills the html placeholders", () => {
    const html = '<html lang="en"%magpie.theme%><head>%magpie.themecolor%</head>';
    expect(renderThemedHtml(html, "dark")).toBe(
      '<html lang="en" data-theme="dark"><head><meta name="theme-color" content="#2b2d31"></head>',
    );
    expect(renderThemedHtml(html, "device")).toContain('<html lang="en">');
  });

  it("validates the form schema", () => {
    expect(v.safeParse(themeSchema, { theme: "light" }).success).toBe(true);
    expect(v.safeParse(themeSchema, { theme: "neon" }).success).toBe(false);
  });
});
