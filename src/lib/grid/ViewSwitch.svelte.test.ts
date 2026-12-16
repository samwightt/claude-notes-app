import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import ViewSwitch from "./ViewSwitch.svelte";

describe("ViewSwitch", () => {
  it("marks the current view as pressed", async () => {
    render(ViewSwitch, { view: "table", onchange: vi.fn<(view: string) => void>() });
    await expect
      .element(page.getByRole("button", { name: "Table" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect
      .element(page.getByRole("button", { name: "Grid" }))
      .toHaveAttribute("aria-pressed", "false");
  });

  it("reports the other view when clicked and ignores the current one", async () => {
    const onchange = vi.fn<(view: string) => void>();
    render(ViewSwitch, { view: "grid", onchange });
    await page.getByRole("button", { name: "Grid" }).click();
    expect(onchange).not.toHaveBeenCalled();
    await page.getByRole("button", { name: "Table" }).click();
    expect(onchange).toHaveBeenCalledWith("table");
  });
});
