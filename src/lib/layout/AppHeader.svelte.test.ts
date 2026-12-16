import { cdp, page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import "../../app.css";
import AppHeader from "./AppHeader.svelte";

describe("AppHeader", () => {
  const account = {
    name: "Ada",
    entries: ["settings", "invites", "shortcuts", "sign-out"] as (
      | "settings"
      | "invites"
      | "shortcuts"
      | "sign-out"
    )[],
  };

  it("shows the account menu with the user's name when signed in", async () => {
    render(AppHeader, { signedIn: true, account });
    await expect.element(page.getByRole("button", { name: "Account menu for Ada" })).toBeVisible();
  });

  it("registers an invite action when signed in", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: true, account, navigate });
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

  it("hides the account menu when signed out", async () => {
    render(AppHeader, { signedIn: false });
    await expect
      .element(page.getByRole("button", { name: /Account menu/ }))
      .not.toBeInTheDocument();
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

  it("links to On this day and registers a Go to On this day action", async () => {
    const navigate = vi.fn<(path: string) => unknown>();
    const screen = await render(AppHeader, { signedIn: true, navigate });
    await expect
      .element(page.getByRole("link", { name: "On this day" }))
      .toHaveAttribute("href", "/on-this-day");
    expect(registry.dispatch("y")).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/on-this-day");
    screen.unmount();
  });

  it("hides the trash when signed out", async () => {
    render(AppHeader, { signedIn: false });
    await expect.element(page.getByRole("link", { name: "Trash" })).not.toBeInTheDocument();
  });

  it("eases link colour through the motion token and not under reduced motion", async () => {
    render(AppHeader, { signedIn: true });
    const link = page.getByRole("link", { name: "Trash" }).element();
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
