import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import SettingsPage from "./+page.svelte";

const themeForm = { id: "t", valid: true, posted: false, errors: {}, data: { theme: "device" } };

describe("settings page", () => {
  it("has a heading and one labelled region per section", async () => {
    render(SettingsPage, { data: { themeForm } as never });
    await expect.element(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Appearance" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Passkeys" })).toBeVisible();
  });

  it("puts the theme control in the Appearance section", async () => {
    render(SettingsPage, { data: { themeForm } as never });
    const appearance = page.getByRole("region", { name: "Appearance" });
    await expect.element(appearance.getByRole("radio", { name: "Device" })).toBeChecked();
  });

  it("links the section navigation to each section", async () => {
    render(SettingsPage, { data: { themeForm } as never });
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect
      .element(nav.getByRole("link", { name: "Appearance" }))
      .toHaveAttribute("href", "#appearance");
    await expect
      .element(nav.getByRole("link", { name: "Passkeys" }))
      .toHaveAttribute("href", "#passkeys");
  });
});
