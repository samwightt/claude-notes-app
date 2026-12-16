import * as v from "valibot";

export const THEMES = ["device", "light", "dark"] as const;
export type Theme = (typeof THEMES)[number];

export const DEFAULT_THEME: Theme = "device";

export const THEME_LABELS: Record<Theme, string> = {
  device: "Device",
  light: "Light",
  dark: "Dark",
};

export const themeSchema = v.object({
  theme: v.picklist(THEMES, "Choose Device, Light or Dark"),
});

export const THEME_COLORS = { dark: "#2b2d31", light: "#c6cad0" } as const;

export function parseTheme(value: unknown): Theme {
  return THEMES.find((theme) => theme === value) ?? DEFAULT_THEME;
}

export function nextTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length];
}

export function themeAttribute(theme: Theme) {
  return theme === "device" ? "" : ` data-theme="${theme}"`;
}

export function themeColorMeta(theme: Theme) {
  const tag = (color: string, media = "") =>
    `<meta name="theme-color" content="${color}"${media ? ` media="${media}"` : ""}>`;
  if (theme === "light") return tag(THEME_COLORS.light);
  if (theme === "dark") return tag(THEME_COLORS.dark);
  return (
    tag(THEME_COLORS.light, "(prefers-color-scheme: light)") +
    tag(THEME_COLORS.dark, "(prefers-color-scheme: dark)")
  );
}

export function applyTheme(doc: Document, theme: Theme) {
  const root = doc.documentElement;
  if (theme === "device") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
  const existing = doc.head.querySelectorAll('meta[name="theme-color"]');
  existing.forEach((meta) => meta.remove());
  doc.head.insertAdjacentHTML("beforeend", themeColorMeta(theme));
}

export function renderThemedHtml(html: string, theme: Theme) {
  return html
    .replace("%magpie.theme%", themeAttribute(theme))
    .replace("%magpie.themecolor%", themeColorMeta(theme));
}

export function syncTheme(doc: Document, theme: Theme) {
  const current = parseTheme(doc.documentElement.getAttribute("data-theme"));
  if (current !== theme) applyTheme(doc, theme);
}
