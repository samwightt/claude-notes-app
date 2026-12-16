import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import EmptyLibrary from "./EmptyLibrary.svelte";

describe("EmptyLibrary", () => {
  it("explains the three ways to add images", async () => {
    render(EmptyLibrary, { onchoose: () => {} });
    await expect.element(page.getByText("Nothing saved yet.")).toBeVisible();
    await expect.element(page.getByText(/Drop images here, paste them/)).toBeVisible();
    await expect.element(page.getByText("u", { exact: true })).toBeVisible();
  });

  it("opens the file chooser from the button", async () => {
    const onchoose = vi.fn<() => void>();
    render(EmptyLibrary, { onchoose });
    await page.getByRole("button", { name: "Upload images" }).click();
    expect(onchoose).toHaveBeenCalledOnce();
  });

  it("highlights the zone while dragging", async () => {
    const { container } = await render(EmptyLibrary, { onchoose: () => {}, dragging: true });
    expect(container.querySelector(".zone.dragging")).not.toBeNull();
  });

  it("is not highlighted by default", async () => {
    const { container } = await render(EmptyLibrary, { onchoose: () => {} });
    expect(container.querySelector(".zone:not(.dragging)")).not.toBeNull();
  });

  it("mentions the add link shortcut", async () => {
    render(EmptyLibrary, { onchoose: () => {} });
    await expect.element(page.getByText("a", { exact: true })).toBeVisible();
  });
});
