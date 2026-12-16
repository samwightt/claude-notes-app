import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import AppHeader from "./AppHeader.svelte";

describe("AppHeader", () => {
  it("links to settings with a 44px touch target when signed in", async () => {
    render(AppHeader, { signedIn: true });
    const link = page.getByRole("link", { name: "Settings" });
    await expect.element(link).toHaveAttribute("href", "/settings");
    expect(link.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
  });

  it("hides settings when signed out", async () => {
    render(AppHeader, { signedIn: false });
    await expect.element(page.getByRole("link", { name: "Settings" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: "Magpie" })).toBeVisible();
  });

  it("registers a Go to settings action that navigates", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: true, navigate });
    const action = registry.list().find((a) => a.id === "nav.settings");
    expect(action?.label).toBe("Go to settings");

    expect(registry.dispatch(",")).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/settings");

    screen.unmount();
    expect(registry.list().some((a) => a.id === "nav.settings")).toBe(false);
  });

  it("does not offer the action when signed out", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: false, navigate });
    expect(registry.dispatch(",")).toBe(false);
    expect(navigate).not.toHaveBeenCalled();
    screen.unmount();
  });
});
