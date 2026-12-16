import { cdp, page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import "../../app.css";
import AppHeader from "./AppHeader.svelte";

describe("AppHeader", () => {
  it("links to settings when signed in", async () => {
    render(AppHeader, { signedIn: true });
    await expect
      .element(page.getByRole("link", { name: "Settings" }))
      .toHaveAttribute("href", "/settings");
  });

  it("links to the invite page when signed in and registers an action for it", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: true, navigate });
    await expect
      .element(page.getByRole("link", { name: "Invite" }))
      .toHaveAttribute("href", "/invites");
    expect(registry.list().find((a) => a.id === "nav.invites")?.label).toBe("Invite a user");
    expect(registry.dispatch("i")).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/invites");
    screen.unmount();
  });

  it("shows the notification bell only when signed in", async () => {
    const screen = await render(AppHeader, { signedIn: true });
    await expect.element(page.getByRole("button", { name: /Notifications/ })).toBeVisible();
    screen.unmount();
    render(AppHeader, { signedIn: false });
    await expect
      .element(page.getByRole("button", { name: /Notifications/ }))
      .not.toBeInTheDocument();
  });

  it("hides invites when signed out", async () => {
    render(AppHeader, { signedIn: false });
    await expect.element(page.getByRole("link", { name: "Invite" })).not.toBeInTheDocument();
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

  it("links to the trash and registers a Go to trash action", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: true, navigate });
    await expect
      .element(page.getByRole("link", { name: "Trash" }))
      .toHaveAttribute("href", "/trash");
    expect(registry.dispatch("T")).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/trash");
    screen.unmount();
  });

  it("hides the trash when signed out", async () => {
    render(AppHeader, { signedIn: false });
    await expect.element(page.getByRole("link", { name: "Trash" })).not.toBeInTheDocument();
  });

  it("eases link colour through the motion token and not under reduced motion", async () => {
    render(AppHeader, { signedIn: true });
    const link = page.getByRole("link", { name: "Settings" }).element();
    const style = getComputedStyle(link);
    expect(style.transitionProperty).toBe("color");
    expect(style.transitionDuration).toBe("0.1s");
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "reduce" }],
    });
    expect(getComputedStyle(link).transitionDuration).toBe("0s");
    await cdp().send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-reduced-motion", value: "no-preference" }],
    });
  });
});
