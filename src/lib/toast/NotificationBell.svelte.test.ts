import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import NotificationBell from "./NotificationBell.svelte";
import { createToasts } from "./toasts.svelte.js";

describe("NotificationBell", () => {
  it("opens the history with newest first, kind and time, and closes with Escape", async () => {
    const toasts = createToasts();
    render(NotificationBell, { toasts });
    toasts.success("Older");
    toasts.error("Newer");
    await page.getByRole("button", { name: /Notifications/ }).click();
    const dialog = page.getByRole("dialog", { name: "Notification history" });
    await expect.element(dialog).toBeVisible();
    const items = dialog.getByRole("listitem").elements();
    expect(items[0].textContent).toContain("Newer");
    expect(items[0].textContent).toContain("error");
    expect(items[1].textContent).toContain("success");
    expect(registry.dispatch("Escape")).toBe(true);
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it("shows an unread indicator for new errors that clears on open", async () => {
    const toasts = createToasts();
    render(NotificationBell, { toasts });
    toasts.error("Upload failed");
    await expect
      .element(page.getByRole("button", { name: "Notifications, unread error" }))
      .toBeVisible();
    await page.getByRole("button", { name: /Notifications/ }).click();
    await expect.element(page.getByRole("button", { name: "Notifications" })).toBeVisible();
    expect(toasts.hasUnreadError).toBe(false);
  });

  it("keeps the action on a history entry and runs it", async () => {
    const toasts = createToasts(1);
    render(NotificationBell, { toasts });
    const run = vi.fn<() => void>();
    toasts.success("Moved to trash", { action: { label: "Undo", run } });
    await page.getByRole("button", { name: /Notifications/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Undo" }).click();
    expect(run).toHaveBeenCalledOnce();
    await expect
      .element(page.getByRole("dialog").getByRole("button", { name: "Undo" }))
      .not.toBeInTheDocument();
  });

  it("toggles with the registered shortcut and navigates with arrows and vim keys", async () => {
    const toasts = createToasts();
    render(NotificationBell, { toasts });
    const run = vi.fn<() => void>();
    toasts.success("Third", { action: { label: "Undo", run } });
    toasts.error("Second");
    toasts.success("First");
    toasts.dismiss(toasts.items.find((t) => t.action)!.id);
    await expect
      .poll(() => registry.list().some((a) => a.id === "notifications.toggle"))
      .toBe(true);
    expect(registry.list().find((a) => a.id === "notifications.toggle")?.label).toBe(
      "Show notification history",
    );
    expect(registry.dispatch("N")).toBe(true);
    const dialog = page.getByRole("dialog", { name: "Notification history" });
    await expect.element(dialog).toBeVisible();
    expect(registry.dispatch("j")).toBe(true);
    expect(registry.dispatch("ArrowDown")).toBe(true);
    await expect
      .poll(() => dialog.getByRole("listitem").elements()[2].classList.contains("selected"))
      .toBe(true);
    expect(registry.dispatch("Enter")).toBe(true);
    expect(run).toHaveBeenCalledOnce();
    expect(registry.dispatch("k")).toBe(true);
    await expect
      .poll(() => dialog.getByRole("listitem").elements()[1].classList.contains("selected"))
      .toBe(true);
    expect(registry.dispatch("N")).toBe(true);
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it("shows a single Undo while the toast is live and offers it in history only after", async () => {
    const toasts = createToasts(1000);
    render(NotificationBell, { toasts });
    const run = vi.fn<() => void>();
    toasts.success("Moved to trash", { action: { label: "Undo", run } });
    await page.getByRole("button", { name: /Notifications/ }).click();
    const dialog = page.getByRole("dialog", { name: "Notification history" });
    await expect.element(dialog.getByText(/showing now/)).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Undo" })).not.toBeInTheDocument();
    expect(registry.dispatch("Enter")).toBe(true);
    expect(run).not.toHaveBeenCalled();
    toasts.dismiss(toasts.items[0].id);
    await dialog.getByRole("button", { name: "Undo" }).click();
    expect(run).toHaveBeenCalledOnce();
    await expect.element(dialog.getByText(/done/)).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });

  it("hides an entry's action while something else on screen still offers it", async () => {
    const toasts = createToasts();
    render(NotificationBell, { toasts });
    const run = vi.fn<() => void>();
    let onScreen = $state(true);
    toasts.note("error", "Upload failed: a.png", { label: "Retry", run }, () => onScreen);
    await page.getByRole("button", { name: /Notifications/ }).click();
    const dialog = page.getByRole("dialog", { name: "Notification history" });
    await expect.element(dialog.getByText(/showing now/)).toBeVisible();
    await expect.element(dialog.getByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(registry.dispatch("Enter")).toBe(true);
    expect(run).not.toHaveBeenCalled();
    onScreen = false;
    await expect.element(dialog.getByText(/showing now/)).not.toBeInTheDocument();
    await dialog.getByRole("button", { name: "Retry" }).click();
    expect(run).toHaveBeenCalledOnce();
  });

  it("closes on an outside press but not on a press inside", async () => {
    const toasts = createToasts();
    render(NotificationBell, { toasts });
    toasts.success("Saved");
    await page.getByRole("button", { name: /Notifications/ }).click();
    const dialog = page.getByRole("dialog", { name: "Notification history" });
    await dialog.getByText("Notifications").click();
    await expect.element(dialog).toBeVisible();
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    await expect.element(dialog).not.toBeInTheDocument();
  });

  it("says so when there is no history", async () => {
    render(NotificationBell, { toasts: createToasts() });
    await userEvent.click(page.getByRole("button", { name: "Notifications" }));
    await expect.element(page.getByText("Nothing yet.")).toBeVisible();
  });
});
