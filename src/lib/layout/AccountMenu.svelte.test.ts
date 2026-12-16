import { page, userEvent } from "vite-plus/test/browser";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";
import { toasts } from "#lib/toast/toasts.svelte.js";
import type { SignOutDeps } from "#lib/sign-out.js";
import AccountMenu from "./AccountMenu.svelte";

const all = ["settings", "invites", "shortcuts", "sign-out"] as const;

function setup(overrides: Partial<Parameters<typeof render<typeof AccountMenu>>[1]> = {}) {
  const signOut = vi.fn<SignOutDeps["signOut"]>(async () => ({}));
  const navigate = vi.fn<SignOutDeps["navigate"]>();
  const props = { name: "Ada", entries: [...all], signOut, navigate, ...overrides } as never;
  return { signOut, navigate, screen: render(AccountMenu, props) };
}

const trigger = () => page.getByRole("button", { name: "Account menu for Ada" });

describe("AccountMenu", () => {
  const onKeydown = (event: KeyboardEvent) => handleKeydown(registry, event);
  beforeAll(() => window.addEventListener("keydown", onKeydown));
  afterAll(() => window.removeEventListener("keydown", onKeydown));

  it("opens from the trigger and lists every entry", async () => {
    setup();
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "false");
    await trigger().click();
    await expect.element(trigger()).toHaveAttribute("aria-expanded", "true");
    await expect
      .element(page.getByRole("menuitem", { name: "Settings" }))
      .toHaveAttribute("href", "/settings");
    await expect
      .element(page.getByRole("menuitem", { name: "Invite" }))
      .toHaveAttribute("href", "/invites");
    await expect.element(page.getByRole("menuitem", { name: "Keyboard shortcuts" })).toBeVisible();
    await expect.element(page.getByRole("menuitem", { name: "Sign out" })).toBeVisible();
  });

  it("hides entries the user is not offered", async () => {
    setup({ entries: ["settings", "sign-out"] });
    await trigger().click();
    await expect.element(page.getByRole("menuitem", { name: "Invite" })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("menuitem", { name: "Keyboard shortcuts" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("menuitem", { name: "Settings" })).toBeVisible();
  });

  it("moves focus with arrow and vim keys and wraps around", async () => {
    setup();
    await trigger().click();
    await expect.element(page.getByRole("menuitem", { name: "Settings" })).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(page.getByRole("menuitem", { name: "Invite" })).toHaveFocus();
    await userEvent.keyboard("j");
    await expect.element(page.getByRole("menuitem", { name: "Keyboard shortcuts" })).toHaveFocus();
    await userEvent.keyboard("k");
    await expect.element(page.getByRole("menuitem", { name: "Invite" })).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}{ArrowUp}");
    await expect.element(page.getByRole("menuitem", { name: "Sign out" })).toHaveFocus();
  });

  it("closes on Escape and returns focus to the trigger", async () => {
    setup();
    await trigger().click();
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
    await expect.element(trigger()).toHaveFocus();
  });

  it("closes on an outside click", async () => {
    setup();
    await trigger().click();
    await userEvent.click(document.body);
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

  it("closes when keyboard focus leaves the menu", async () => {
    render(AccountMenu, {
      name: "Ada",
      entries: [...all],
      signOut: vi.fn<SignOutDeps["signOut"]>(),
      navigate: vi.fn<SignOutDeps["navigate"]>(),
    } as never);
    await trigger().click();
    await userEvent.keyboard("{Tab}");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

  it("toggles with the m shortcut", async () => {
    setup();
    await userEvent.keyboard("m");
    await expect.element(page.getByRole("menu")).toBeVisible();
    await userEvent.keyboard("m");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

  it("signs out and goes to the login page", async () => {
    const { signOut, navigate } = setup();
    await trigger().click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await vi.waitFor(() =>
      expect(navigate).toHaveBeenCalledWith("/login", { invalidateAll: true }),
    );
    expect(signOut).toHaveBeenCalledOnce();
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

  it("registers sign out as an action with a clear label", async () => {
    const { signOut } = setup();
    const action = registry.list().find((a) => a.id === "account.sign-out");
    expect(action?.label).toBe("Sign out");
    action?.run();
    await vi.waitFor(() => expect(signOut).toHaveBeenCalled());
  });

  it("shows an error toast and stays put when sign out fails", async () => {
    const error = vi.spyOn(toasts, "error");
    const { navigate } = setup({
      signOut: vi.fn<SignOutDeps["signOut"]>(async () => ({ error: { message: "Server down" } })),
    });
    await trigger().click();
    await page.getByRole("menuitem", { name: "Sign out" }).click();
    await vi.waitFor(() => expect(error).toHaveBeenCalledWith("Server down"));
    expect(navigate).not.toHaveBeenCalled();
  });

  it("opens the shortcut help from its entry", async () => {
    setup();
    const dispatch = vi.spyOn(registry, "dispatch");
    await trigger().click();
    await page.getByRole("menuitem", { name: "Keyboard shortcuts" }).click();
    expect(dispatch).toHaveBeenCalledWith("?");
    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();
  });

  describe("with a touch screen", () => {
    afterEach(() => emulatePointer("fine"));

    it("gives every entry the same height and no less than the touch target", async () => {
      await emulatePointer("coarse");
      setup({ entries: ["settings", "invites", "sign-out"] });
      await trigger().click();
      const heights = page
        .getByRole("menuitem")
        .elements()
        .map((el) => el.getBoundingClientRect().height);
      expect(heights).toHaveLength(3);
      expect(new Set(heights.map(Math.round)).size).toBe(1);
      expect(heights[0]).toBeGreaterThanOrEqual(touchTarget());
    });

    it("hides the keyboard shortcuts entry and skips it when moving", async () => {
      await emulatePointer("coarse");
      setup();
      await trigger().click();
      await expect
        .element(page.getByRole("menuitem", { name: "Keyboard shortcuts" }))
        .not.toBeInTheDocument();
      await userEvent.keyboard("{ArrowDown}");
      await expect.element(page.getByRole("menuitem", { name: "Invite" })).toHaveFocus();
      await userEvent.keyboard("{ArrowDown}");
      await expect.element(page.getByRole("menuitem", { name: "Sign out" })).toHaveFocus();
    });

    it("keeps the keyboard shortcuts entry with a fine pointer", async () => {
      await emulatePointer("fine");
      setup();
      await trigger().click();
      await expect
        .element(page.getByRole("menuitem", { name: "Keyboard shortcuts" }))
        .toBeVisible();
    });
  });
});
