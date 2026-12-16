import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import { toasts } from "#lib/toast/toasts.svelte.js";
import type { Density } from "#lib/density.js";
import DensitySwitch from "./DensitySwitch.svelte";

const pressed = (name: string) =>
  page.getByRole("button", { name }).element().getAttribute("aria-pressed");

describe("DensitySwitch", () => {
  it("shows the current density and saves a new choice", async () => {
    const save = vi.fn<(density: Density) => Promise<boolean>>().mockResolvedValue(true);
    render(DensitySwitch, { density: "comfortable", save });
    expect(pressed("Comfortable")).toBe("true");
    await page.getByRole("button", { name: "Large" }).click();
    expect(save).toHaveBeenCalledWith("large");
    await expect.poll(() => pressed("Large")).toBe("true");
    expect(pressed("Comfortable")).toBe("false");
  });

  it("does not save when the density is unchanged", async () => {
    const save = vi.fn<(density: Density) => Promise<boolean>>().mockResolvedValue(true);
    render(DensitySwitch, { density: "compact", save });
    await page.getByRole("button", { name: "Compact" }).click();
    expect(save).not.toHaveBeenCalled();
  });

  it("goes back and reports an error when saving fails", async () => {
    const save = vi.fn<(density: Density) => Promise<boolean>>().mockResolvedValue(false);
    render(DensitySwitch, { density: "comfortable", save });
    await page.getByRole("button", { name: "Compact" }).click();
    await expect.poll(() => pressed("Comfortable")).toBe("true");
    expect(toasts.items.map((t) => t.message)).toContain("Could not save the tile density");
  });

  it("keeps a newer choice when an older save fails", async () => {
    let failFirst!: (ok: boolean) => void;
    const save = vi
      .fn<(density: Density) => Promise<boolean>>()
      .mockImplementationOnce(() => new Promise((resolve) => (failFirst = resolve)))
      .mockResolvedValue(true);
    render(DensitySwitch, { density: "comfortable", save });
    await page.getByRole("button", { name: "Large" }).click();
    await page.getByRole("button", { name: "Compact" }).click();
    failFirst(false);
    await expect.poll(() => pressed("Compact")).toBe("true");
  });

  it("registers a shortcut that cycles the density", async () => {
    const save = vi.fn<(density: Density) => Promise<boolean>>().mockResolvedValue(true);
    render(DensitySwitch, { density: "large", save });
    await expect.poll(() => registry.list().some((a) => a.id === "grid.density.cycle")).toBe(true);
    expect(registry.list().find((a) => a.id === "grid.density.cycle")?.label).toContain("density");
    expect(registry.dispatch("d")).toBe(true);
    expect(save).toHaveBeenCalledWith("compact");
    await expect.poll(() => pressed("Compact")).toBe("true");
  });
});
