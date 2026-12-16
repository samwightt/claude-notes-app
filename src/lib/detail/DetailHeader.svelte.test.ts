import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import "../../app.css";
import DetailHeader from "./DetailHeader.svelte";

const props = {
  name: "Thing",
  noun: "image",
  newerId: "n",
  olderId: "o",
  boardHref: "/",
  ontrash: () => {},
};
const nav = (id: string, label: string, keys: string[]) => ({
  id,
  label,
  keys,
  run: () => {},
});

describe("disabled toolbar buttons", () => {
  it("keep the solid, gradient button look without a shadow", async () => {
    render(DetailHeader, { ...props, newerId: null });
    const style = getComputedStyle(page.getByRole("button", { name: "← Newer" }).element());
    expect(style.borderStyle).toBe("solid");
    expect(style.backgroundImage).toContain("gradient");
    expect(style.boxShadow).toBe("none");
    expect(style.cursor).toBe("not-allowed");
  });
});

describe("DetailHeader on a phone", () => {
  afterEach(() => page.viewport(414, 896));

  it("keeps each navigation label on one line and puts Move to trash on its own row", async () => {
    await page.viewport(390, 844);
    render(DetailHeader, props);
    const rect = (name: string, role: "link" | "button" = "link") =>
      page.getByRole(role, { name }).element().getBoundingClientRect();
    const newer = rect("← Newer");
    const board = rect("Board");
    const older = rect("Older →");
    const trash = rect("Move to trash", "button");

    expect(newer.height).toBe(board.height);
    expect(older.height).toBe(board.height);

    expect(newer.height).toBeLessThan(36);
    expect(trash.bottom).toBeLessThanOrEqual(newer.top);
    expect(trash.right).toBeGreaterThan(older.right - 1);
  });
});

describe("DetailHeader hints", () => {
  const cleanups: Array<() => void> = [];
  afterEach(() => cleanups.splice(0).forEach((cleanup) => cleanup()));

  it("reads the toolbar titles from the registered actions", async () => {
    cleanups.push(
      registry.register(
        nav("detail.newer", "Newer image", ["ArrowLeft", "h"]),
        nav("detail.older", "Older image", ["ArrowRight", "l"]),
        nav("detail.back", "Back to the board", ["Escape"]),
      ),
    );
    render(DetailHeader, props);
    const newer = page.getByRole("link", { name: "← Newer" });
    await expect.element(newer).toHaveAttribute("title", "Newer image (← or h)");
    await expect.element(newer).toHaveAttribute("aria-keyshortcuts", "ArrowLeft h");
    await expect
      .element(page.getByRole("link", { name: "Older →" }))
      .toHaveAttribute("title", "Older image (→ or l)");
    await expect
      .element(page.getByRole("link", { name: "Board" }))
      .toHaveAttribute("title", "Back to the board (Esc)");
  });

  it("follows the keys when the registered action changes", async () => {
    const unregister = registry.register(nav("detail.newer", "Newer image", ["ArrowLeft", "h"]));
    render(DetailHeader, props);
    const newer = page.getByRole("link", { name: "← Newer" });
    await expect.element(newer).toHaveAttribute("title", "Newer image (← or h)");

    unregister();
    cleanups.push(registry.register(nav("detail.newer", "Newer image", ["ArrowUp", "k"])));
    await expect.element(newer).toHaveAttribute("title", "Newer image (↑ or k)");
  });

  it("has no title when nothing is registered", async () => {
    render(DetailHeader, props);
    await expect.element(page.getByRole("link", { name: "Board" })).not.toHaveAttribute("title");
  });
});
