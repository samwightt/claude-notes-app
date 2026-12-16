import { page } from "vite-plus/test/browser";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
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

  describe("section navigation", () => {
    const view = () =>
      render(SettingsPage, {
        data: { themeForm, passkeys, password, activity: [], usage } as never,
      });
    const nav = () => page.getByRole("navigation", { name: "Settings sections" });

    afterEach(async () => {
      history.replaceState(null, "", location.pathname);
      await emulatePointer("fine");
    });

    it("marks the first section as current and moves the mark when a link is chosen", async () => {
      view();
      await expect
        .element(nav().getByRole("link", { name: "Appearance" }))
        .toHaveAttribute("aria-current", "location");
      await expect
        .element(nav().getByRole("link", { name: "Passkeys" }))
        .not.toHaveAttribute("aria-current");
      await nav().getByRole("link", { name: "Passkeys" }).click();
      await expect
        .element(nav().getByRole("link", { name: "Passkeys" }))
        .toHaveAttribute("aria-current", "location");
      await expect
        .element(nav().getByRole("link", { name: "Appearance" }))
        .not.toHaveAttribute("aria-current");
    });

    it("follows the address hash", async () => {
      view();
      location.hash = "#activity";
      await expect
        .element(nav().getByRole("link", { name: "Sign-in activity" }))
        .toHaveAttribute("aria-current", "location");
    });

    it("styles links as tabs, not underlined hyperlinks, with a visible current state", async () => {
      view();
      const current = nav().getByRole("link", { name: "Appearance" }).element();
      const other = nav().getByRole("link", { name: "Passkeys" }).element();
      expect(getComputedStyle(other).textDecorationLine).toBe("none");
      expect(getComputedStyle(current).fontWeight).toBe("700");
      expect(getComputedStyle(other).fontWeight).not.toBe("700");
    });

    it("keeps one scrolling row of touch-sized links on a narrow touch screen", async () => {
      await page.viewport(390, 844);
      await emulatePointer("coarse");
      view();
      const links = nav().getByRole("link").elements();
      const tops = new Set(links.map((link) => Math.round(link.getBoundingClientRect().top)));
      expect(tops.size).toBe(1);
      for (const link of links) {
        expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
      }
      expect(getComputedStyle(nav().element()).overflowX).toBe("auto");
      await page.viewport(414, 896);
    });
  });

  describe("theme radio cards", () => {
    it("centres the dot with the label and gives every card the same height", async () => {
      render(SettingsPage, {
        data: { themeForm, passkeys, password, activity: [], usage } as never,
      });
      const cards = page
        .getByRole("region", { name: "Appearance" })
        .getByRole("radio")
        .elements()
        .map((radio) => radio.closest("label")!);
      expect(cards).toHaveLength(3);
      const heights = cards.map((card) => Math.round(card.getBoundingClientRect().height));
      expect(new Set(heights).size).toBe(1);
      for (const card of cards) {
        const dot = card.querySelector("input")!.getBoundingClientRect();
        const box = card.getBoundingClientRect();
        expect(Math.abs(dot.top + dot.height / 2 - (box.top + box.height / 2))).toBeLessThan(1.5);
      }
    });
  });
});
