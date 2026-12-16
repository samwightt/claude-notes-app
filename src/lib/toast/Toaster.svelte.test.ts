import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import Toaster from "./Toaster.svelte";
import { createToasts } from "./toasts.svelte.js";

describe("Toaster", () => {
  it("shows toasts and dismisses them on request", async () => {
    const toasts = createToasts();
    render(Toaster, { toasts });
    toasts.success("Passkey added");
    toasts.error("Could not remove");
    await expect.element(page.getByText("Passkey added")).toBeVisible();
    await expect.element(page.getByRole("alert").getByText("Could not remove")).toBeVisible();
    await page.getByRole("button", { name: "Dismiss" }).first().click();
    await expect.element(page.getByText("Passkey added")).not.toBeInTheDocument();
  });

  it("runs Undo from the button and from the registered shortcut", async () => {
    const toasts = createToasts();
    render(Toaster, { toasts });
    const run = vi.fn<() => void>();
    toasts.success("Moved to trash", { action: { label: "Undo", run } });
    await page.getByRole("button", { name: "Undo" }).click();
    expect(run).toHaveBeenCalledOnce();
    await expect.element(page.getByText("Moved to trash")).not.toBeInTheDocument();

    toasts.success("Moved to trash", { action: { label: "Undo", run } });
    await expect.poll(() => registry.list().some((a) => a.id === "toast.undo")).toBe(true);
    expect(registry.dispatch("z")).toBe(true);
    expect(run).toHaveBeenCalledTimes(2);
    expect(registry.list().some((a) => a.id === "toast.undo")).toBe(false);
  });

  it("does not register Undo when no toast has an action", async () => {
    const toasts = createToasts();
    render(Toaster, { toasts });
    toasts.success("Passkey added");
    expect(registry.dispatch("z")).toBe(false);
  });

  it("shows a merged count and a labelled icon close button", async () => {
    const toasts = createToasts();
    render(Toaster, { toasts });
    toasts.success("Note saved");
    toasts.success("Note saved");
    toasts.success("Note saved");
    await expect.element(page.getByText("×3")).toBeVisible();
    expect(page.getByText("Note saved").elements()).toHaveLength(1);
    expect(page.getByText("3 times").element().classList.contains("visually-hidden")).toBe(true);
    await page.getByRole("button", { name: "Dismiss" }).click();
    await expect.element(page.getByText("Note saved")).not.toBeInTheDocument();
  });
});
