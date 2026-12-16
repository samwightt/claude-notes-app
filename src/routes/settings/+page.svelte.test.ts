import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import SettingsPage from "./+page.svelte";

describe("settings page", () => {
  it("has a heading and one labelled region per section", async () => {
    render(SettingsPage);
    await expect.element(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Appearance" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Passkeys" })).toBeVisible();
  });

  it("links the section navigation to each section", async () => {
    render(SettingsPage);
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect
      .element(nav.getByRole("link", { name: "Appearance" }))
      .toHaveAttribute("href", "#appearance");
    await expect
      .element(nav.getByRole("link", { name: "Passkeys" }))
      .toHaveAttribute("href", "#passkeys");
  });

  it("keeps the section links first in tab order", async () => {
    render(SettingsPage);
    const links = [...document.querySelectorAll("a")].map((a) => a.textContent);
    expect(links).toEqual(["Appearance", "Passkeys"]);
  });
});
