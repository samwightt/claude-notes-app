import { page, userEvent } from "vite-plus/test/browser";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";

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

const defaults = { themeForm, passkeys, password, activity: [], usage };
const view = (overrides: Record<string, unknown> = {}) =>
  render(SettingsPage, { data: { ...defaults, ...overrides } as never });
const nav = () => page.getByRole("navigation", { name: "Settings sections" });
const tab = (name: string) => nav().getByRole("tab", { name });
const choose = (name: string) => tab(name).click();

describe("settings page", () => {
  const onKeydown = (event: KeyboardEvent) => handleKeydown(registry, event);
  beforeAll(() => window.addEventListener("keydown", onKeydown));
  afterAll(() => window.removeEventListener("keydown", onKeydown));

  afterEach(async () => {
    history.replaceState(null, "", location.pathname);
    await emulatePointer("fine");
  });

  it("has a heading and shows only the Appearance section first", async () => {
    view();
    await expect.element(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Appearance" })).toBeVisible();
    await expect.element(page.getByRole("region", { name: "Passkeys" })).not.toBeInTheDocument();
  });

  it("puts the theme control in the Appearance section", async () => {
    view();
    const appearance = page.getByRole("region", { name: "Appearance" });
    await expect.element(appearance.getByRole("radio", { name: "Device" })).toBeChecked();
  });

  it("lists the passkeys inside the Passkeys section", async () => {
    view();
    await choose("Passkeys");
    await expect
      .element(page.getByRole("region", { name: "Passkeys" }).getByText("1Password").first())
      .toBeVisible();
  });

  it("shows a Password section when password sign-in is on", async () => {
    view();
    await choose("Password");
    await expect.element(page.getByRole("region", { name: "Password" })).toBeVisible();
  });

  it("hides the Password tab when password sign-in is off", async () => {
    view({ password: { ...password, enabled: false } });
    await expect.element(tab("Password")).not.toBeInTheDocument();
  });

  it("allows removing the last passkey once a password exists", async () => {
    view({ password: { enabled: true, username: "sam", hasPassword: true } });
    await choose("Passkeys");
    await expect.element(page.getByRole("button", { name: "Remove 1Password" })).toBeEnabled();
  });

  it("links to the background job status page from Storage", async () => {
    view();
    await choose("Storage");
    await expect
      .element(page.getByRole("link", { name: "Background job status" }))
      .toHaveAttribute("href", "/settings/status");
  });

  it("opens the Other devices tab when a sign-in link was just created", async () => {
    render(SettingsPage, {
      data: { ...defaults, deviceLinks: [] } as never,
      form: {
        deviceLink: { url: "https://example.test/link", expiresAt: "2026-12-17T00:00:00Z" },
      } as never,
    });
    await expect.element(page.getByRole("region", { name: "Other devices" }).last()).toBeVisible();
  });

  describe("tabs", () => {
    it("shows exactly the selected section and keeps tab and content in agreement", async () => {
      view();
      await expect.element(tab("Appearance")).toHaveAttribute("aria-selected", "true");
      await choose("Passkeys");
      await expect.element(tab("Passkeys")).toHaveAttribute("aria-selected", "true");
      await expect.element(tab("Appearance")).toHaveAttribute("aria-selected", "false");
      await expect.element(page.getByRole("region", { name: "Passkeys" })).toBeVisible();
      await expect
        .element(page.getByRole("region", { name: "Appearance" }))
        .not.toBeInTheDocument();
      expect(location.hash).toBe("#passkeys");
    });

    it("opens the tab named in the address", async () => {
      history.replaceState(null, "", "#activity");
      view();
      await expect.element(tab("Sign-in activity")).toHaveAttribute("aria-selected", "true");
      await expect.element(page.getByRole("region", { name: "Sign-in activity" })).toBeVisible();
    });

    it("follows the address hash when it changes", async () => {
      view();
      location.hash = "#storage";
      await expect.element(tab("Storage")).toHaveAttribute("aria-selected", "true");
    });

    it("moves between tabs with the arrow and vim keys, wrapping at the ends", async () => {
      view();
      await userEvent.keyboard("{ArrowRight}");
      await expect.element(tab("Keyboard")).toHaveAttribute("aria-selected", "true");
      await expect.element(tab("Keyboard")).toHaveFocus();
      await userEvent.keyboard("l");
      await expect.element(tab("Passkeys")).toHaveAttribute("aria-selected", "true");
      await userEvent.keyboard("h");
      await expect.element(tab("Keyboard")).toHaveAttribute("aria-selected", "true");
      await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
      await expect.element(tab("Sign-in activity")).toHaveAttribute("aria-selected", "true");
    });

    it("registers the tab actions with clear labels and arrow plus vim keys", async () => {
      view();
      const actions = registry.list();
      const next = actions.find((a) => a.id === "settings.tab.next");
      const previous = actions.find((a) => a.id === "settings.tab.previous");
      expect(next?.label).toBe("Next settings tab");
      expect(next?.keys).toEqual(expect.arrayContaining(["ArrowRight", "l"]));
      expect(previous?.keys).toEqual(expect.arrayContaining(["ArrowLeft", "h"]));
    });

    it("gives only the selected tab a tab stop", async () => {
      view();
      await expect.element(tab("Appearance")).toHaveAttribute("tabindex", "0");
      await expect.element(tab("Passkeys")).toHaveAttribute("tabindex", "-1");
    });

    it("styles tabs as tabs with a visible selected state", async () => {
      view();
      const selected = tab("Appearance").element();
      const other = tab("Passkeys").element();
      expect(getComputedStyle(selected).fontWeight).toBe("700");
      expect(getComputedStyle(other).fontWeight).not.toBe("700");
    });

    it("keeps the strip under the header while the page scrolls", async () => {
      view();
      expect(getComputedStyle(nav().element()).position).toBe("sticky");
    });

    it("is one scrolling row of touch-sized tabs on a narrow touch screen", async () => {
      await page.viewport(390, 844);
      await emulatePointer("coarse");
      view();
      const tabs = nav().getByRole("tab").elements();
      const tops = new Set(tabs.map((el) => Math.round(el.getBoundingClientRect().top)));
      expect(tops.size).toBe(1);
      for (const el of tabs) {
        expect(el.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
      }
      expect(getComputedStyle(nav().element()).overflowX).toBe("auto");
      await page.viewport(414, 896);
    });

    it("shows a fade cue while tabs are hidden past the edge and reaches them by scrolling", async () => {
      await page.viewport(390, 844);
      view();
      const strip = nav().element() as HTMLElement;
      await expect.poll(() => strip.classList.contains("more")).toBe(true);
      strip.scrollLeft = strip.scrollWidth;
      strip.dispatchEvent(new Event("scroll"));
      await expect.poll(() => strip.classList.contains("more")).toBe(false);
      await page.viewport(414, 896);
    });

    it("brings a tab chosen with the keyboard into view", async () => {
      await page.viewport(390, 844);
      view();
      for (let i = 0; i < 6; i++) await userEvent.keyboard("{ArrowRight}");
      const strip = nav().element().getBoundingClientRect();
      const selected = tab("Sign-in activity").element().getBoundingClientRect();
      expect(selected.right).toBeLessThanOrEqual(strip.right + 1);
      await page.viewport(414, 896);
    });
  });

  describe("theme radio cards", () => {
    it("centres the dot with the label and gives every card the same height", async () => {
      view();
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
