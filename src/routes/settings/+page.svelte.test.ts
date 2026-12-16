import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

vi.mock("$app/navigation", () => ({
  invalidateAll: vi.fn<() => Promise<void>>(),
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  goto: vi.fn<() => Promise<void>>(),
  invalidate: vi.fn<() => Promise<void>>(),
}));
import SettingsPage from "./+page.svelte";

const passkeys = [
  {
    id: "p1",
    name: "1Password",
    createdAt: "2026-12-16T00:00:00.000Z",
    deviceType: "multiDevice",
    backedUp: true,
  },
];
const password = { enabled: true, username: null, hasPassword: false };
const usage = {
  originals: { count: 0, bytes: 0 },
  displays: { count: 0, bytes: 0 },
  thumbnails: { count: 0, bytes: 0 },
  totalBytes: 0,
};
const themeForm = { id: "t", valid: true, posted: false, errors: {}, data: { theme: "device" } };

describe("settings page", () => {
  it("has a heading and one labelled region per section", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    await expect.element(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Appearance" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Passkeys" })).toBeVisible();
  });

  it("puts the theme control in the Appearance section", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    const appearance = page.getByRole("region", { name: "Appearance" });
    await expect.element(appearance.getByRole("radio", { name: "Device" })).toBeChecked();
  });

  it("links the section navigation to each section", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    const nav = page.getByRole("navigation", { name: "Settings sections" });
    await expect
      .element(nav.getByRole("link", { name: "Appearance" }))
      .toHaveAttribute("href", "#appearance");
    await expect
      .element(nav.getByRole("link", { name: "Passkeys" }))
      .toHaveAttribute("href", "#passkeys");
  });

  it("lists the passkeys inside the Passkeys section", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    await expect
      .element(page.getByRole("region", { name: "Passkeys" }).getByText("1Password").first())
      .toBeVisible();
  });

  it("shows a Password section when password sign-in is on", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    await expect.element(page.getByRole("region", { name: "Password" })).toBeVisible();
    await expect
      .element(
        page
          .getByRole("navigation", { name: "Settings sections" })
          .getByRole("link", { name: "Password" }),
      )
      .toHaveAttribute("href", "#password");
  });

  it("hides the Password section when password sign-in is off", async () => {
    render(SettingsPage, {
      data: {
        themeForm,
        passkeys,
        password: { ...password, enabled: false },
        activity: [],
        usage,
      } as never,
    });
    await expect.element(page.getByRole("region", { name: "Password" })).not.toBeInTheDocument();
  });

  it("allows removing the last passkey once a password exists", async () => {
    render(SettingsPage, {
      data: {
        themeForm,
        passkeys,
        password: { enabled: true, username: "sam", hasPassword: true },
        activity: [],
        usage,
      } as never,
    });
    await expect.element(page.getByRole("button", { name: "Remove 1Password" })).toBeEnabled();
  });

  it("links to the background job status page", async () => {
    render(SettingsPage, { data: { themeForm, passkeys, password, activity: [], usage } as never });
    await expect
      .element(page.getByRole("link", { name: "Background job status" }))
      .toHaveAttribute("href", "/settings/status");
  });
});
