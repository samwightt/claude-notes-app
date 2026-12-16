import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { page } from "vite-plus/test/browser";
import TileActions from "./TileActions.svelte";

function props(overrides: Partial<Parameters<typeof render<typeof TileActions>>[1]> = {}) {
  return {
    name: "cat.png",
    selected: false,
    groupable: true,
    ontoggle: vi.fn<() => void>(),
    ontrash: vi.fn<() => void>(),
    ontag: vi.fn<() => void>(),
    ongroup: vi.fn<() => void>(),
    ...overrides,
  };
}

describe("TileActions", () => {
  it("exposes named select, tag, group and trash controls", async () => {
    render(TileActions, props());
    expect(page.getByRole("checkbox", { name: "Select cat.png" }).element()).toBeTruthy();
    for (const label of ["Tag cat.png", "Group cat.png", "Trash cat.png"]) {
      expect(page.getByRole("button", { name: label }).element()).toBeTruthy();
    }
  });

  it("omits the group control when not groupable", async () => {
    render(TileActions, props({ groupable: false }));
    expect(page.getByRole("button", { name: "Group cat.png" }).elements()).toHaveLength(0);
  });

  it("calls the matching handler for each control", async () => {
    const p = props();
    render(TileActions, p);
    for (const label of ["Tag cat.png", "Group cat.png", "Trash cat.png"]) {
      (page.getByRole("button", { name: label }).element() as HTMLElement).click();
    }
    (page.getByRole("checkbox", { name: "Select cat.png" }).element() as HTMLElement).click();
    expect(p.ontag).toHaveBeenCalledOnce();
    expect(p.ongroup).toHaveBeenCalledOnce();
    expect(p.ontrash).toHaveBeenCalledOnce();
    expect(p.ontoggle).toHaveBeenCalledOnce();
  });

  it("reflects the selected state on the checkbox", async () => {
    render(TileActions, props({ selected: true }));
    await expect.element(page.getByRole("checkbox", { name: "Select cat.png" })).toBeChecked();
  });
});
