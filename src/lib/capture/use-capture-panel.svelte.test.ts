import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import CapturePanelFixture from "./CapturePanelFixture.svelte";
import { openPanel } from "./open-panel.svelte.js";

describe("useCapturePanel", () => {
  afterEach(() => (openPanel.current = null));

  it("registers labelled open and cancel actions", async () => {
    render(CapturePanelFixture);
    const labels = () => registry.list().map((action) => [action.id, action.label]);
    expect(labels()).toContainEqual(["fixture.open", "Open the fixture"]);
    registry.dispatch("f");
    await expect.element(page.getByRole("textbox", { name: "Field" })).toBeVisible();
    expect(labels()).toContainEqual(["fixture.cancel", "Close the fixture"]);
    expect(registry.collisions()).toEqual([]);
  });

  it("opens from the button, focuses the field and reports aria-expanded", async () => {
    render(CapturePanelFixture);
    const opener = page.getByRole("button", { name: "Open fixture" });
    await expect.element(opener).toHaveAttribute("aria-expanded", "false");
    await opener.click();
    await expect.element(page.getByRole("textbox", { name: "Field" })).toHaveFocus();
    await expect.element(opener).toHaveAttribute("aria-expanded", "true");
  });

  it("opens from the shortcut and closes on Escape, returning focus to the opener", async () => {
    const onclose = vi.fn<() => void>();
    render(CapturePanelFixture, { onclose });
    registry.dispatch("f");
    await expect.element(page.getByRole("textbox", { name: "Field" })).toHaveFocus();
    registry.dispatch("Escape");
    await expect.element(page.getByRole("textbox", { name: "Field" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Open fixture" })).toHaveFocus();
    expect(onclose).toHaveBeenCalledOnce();
  });

  it("only opens its action while closed and cancels only while open", async () => {
    render(CapturePanelFixture);
    registry.dispatch("Escape");
    expect(openPanel.current).toBeNull();
    registry.dispatch("f");
    await expect.element(page.getByRole("textbox", { name: "Field" })).toBeVisible();
    expect(openPanel.current).toBe("note");
  });

  it("closes when another panel takes over", async () => {
    render(CapturePanelFixture);
    await page.getByRole("button", { name: "Open fixture" }).click();
    await page.getByRole("button", { name: "Other panel" }).click();
    await expect.element(page.getByRole("textbox", { name: "Field" })).not.toBeInTheDocument();
  });
});
