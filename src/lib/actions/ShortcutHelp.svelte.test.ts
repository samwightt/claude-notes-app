import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { arrowAndVim, registry } from "./registry.js";
import ShortcutHelp from "./ShortcutHelp.svelte";

describe("ShortcutHelp", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup());
  });

  it("is closed until the toggle action runs", async () => {
    render(ShortcutHelp);
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();

    registry.dispatch("?");
    await expect.element(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  });

  it("lists registered actions with their keys", async () => {
    cleanups.push(
      registry.register({
        id: "test.next",
        label: "Next image",
        keys: arrowAndVim.right,
        run: () => {},
      }),
    );
    render(ShortcutHelp);
    registry.dispatch("?");

    await expect.element(page.getByText("Next image")).toBeVisible();
    await expect.element(page.getByText("Right arrow")).toBeVisible();
    await expect.element(page.getByText("l", { exact: true })).toBeVisible();
  });

  it("closes on Escape", async () => {
    render(ShortcutHelp);
    registry.dispatch("?");
    await expect.element(page.getByRole("dialog")).toBeVisible();

    registry.dispatch("Escape");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
  });

  it("moves focus into the dialog and returns it on close", async () => {
    const trigger = document.createElement("button");
    document.body.append(trigger);
    trigger.focus();
    render(ShortcutHelp);

    registry.dispatch("?");
    await expect.element(page.getByRole("dialog")).toHaveFocus();

    registry.dispatch("Escape");
    await expect.element(page.getByRole("dialog")).not.toBeInTheDocument();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });
});
