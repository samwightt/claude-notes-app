import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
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

  it("gives the dismiss button the shared touch target style", async () => {
    const toasts = createToasts();
    render(Toaster, { toasts });
    toasts.success("Saved");
    await expect.element(page.getByRole("button", { name: "Dismiss" })).toHaveClass("touch");
  });
});
