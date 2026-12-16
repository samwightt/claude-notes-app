import { afterEach, describe, expect, it } from "vite-plus/test";
import { applyTheme, syncTheme } from "./theme";

const colors = () =>
  [...document.head.querySelectorAll('meta[name="theme-color"]')].map((m) =>
    m.getAttribute("content"),
  );

describe("applyTheme", () => {
  afterEach(() => applyTheme(document, "device"));

  it("sets and clears data-theme on the root element", () => {
    applyTheme(document, "light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    applyTheme(document, "device");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("replaces the theme-color metas instead of stacking them", () => {
    applyTheme(document, "dark");
    applyTheme(document, "dark");
    expect(colors()).toEqual(["#2b2d31"]);
    applyTheme(document, "device");
    expect(colors()).toEqual(["#d4d7db", "#2b2d31"]);
  });

  it("syncTheme corrects a stale attribute but leaves a matching one alone", () => {
    applyTheme(document, "dark");
    const before = document.head.querySelector('meta[name="theme-color"]');
    syncTheme(document, "dark");
    expect(document.head.querySelector('meta[name="theme-color"]')).toBe(before);
    syncTheme(document, "light");
    expect(document.documentElement.getAttribute("data-theme")).toBe("light");
    syncTheme(document, "device");
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });
});
