import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));

import SettingsPage from "./+page.svelte";

const data = {
  passkeys: [
    {
      id: "p1",
      name: "1Password",
      createdAt: "2026-12-16T00:00:00.000Z",
      deviceType: "multiDevice",
      backedUp: true,
    },
  ],
};

describe("settings page", () => {
  it("has a heading and one labelled region per section", async () => {
    render(SettingsPage, { data });
    await expect.element(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Appearance" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Passkeys" })).toBeVisible();
  });

  it("links the section navigation to each section", async () => {
    render(SettingsPage, { data });
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect
      .element(nav.getByRole("link", { name: "Appearance" }))
      .toHaveAttribute("href", "#appearance");
    await expect
      .element(nav.getByRole("link", { name: "Passkeys" }))
      .toHaveAttribute("href", "#passkeys");
  });

  it("lists the passkeys inside the Passkeys section", async () => {
    render(SettingsPage, { data });
    await expect
      .element(page.getByRole("region", { name: "Passkeys" }).getByText("1Password").first())
      .toBeVisible();
  });
});
