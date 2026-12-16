import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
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
    expect(registry.list().some((action) => action.id === "fixture.open")).toBe(false);
  });

  it("calls onshow before opening and onclose when closed from the panel", async () => {
    const onshow = vi.fn<() => void>();
    const onclose = vi.fn<() => void>();
    render(CapturePanelFixture, { onshow, onclose });
    await page.getByRole("button", { name: "Open fixture" }).click();
    expect(onshow).toHaveBeenCalledOnce();
    await page.getByRole("button", { name: "Close fixture" }).click();
    expect(onclose).toHaveBeenCalledOnce();
    await expect.element(page.getByRole("button", { name: "Open fixture" })).toHaveFocus();
  });

  it("runs onclose when another panel takes over, so stale input is cleared", async () => {
    const onclose = vi.fn<() => void>();
    render(CapturePanelFixture, { onclose });
    await page.getByRole("button", { name: "Open fixture" }).click();
    await page.getByRole("button", { name: "Other panel" }).click();
    await expect.element(page.getByRole("textbox", { name: "Field" })).not.toBeInTheDocument();
    await vi.waitFor(() => expect(onclose).toHaveBeenCalledOnce());
  });

  it("closes on Escape pressed inside the field", async () => {
    render(CapturePanelFixture);
    await page.getByRole("button", { name: "Open fixture" }).click();
    const field = page.getByRole("textbox", { name: "Field" }).element();
    handleKeydown(
      registry,
      Object.defineProperty(
        new KeyboardEvent("keydown", { key: "Escape", cancelable: true }),
        "target",
        {
          value: field,
        },
      ),
    );
    await expect.element(page.getByRole("textbox", { name: "Field" })).not.toBeInTheDocument();
  });
});
