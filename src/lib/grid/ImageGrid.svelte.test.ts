import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import ImageGrid from "./ImageGrid.svelte";

const mocks = vi.hoisted(() => ({ goto: vi.fn<(href: string) => Promise<void>>() }));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));

const images = [
  { id: "a", name: "a.png" },
  { id: "b", name: "b.png" },
  { id: "c", name: null },
];

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

describe("ImageGrid", () => {
  beforeEach(() => mocks.goto.mockReset());

  it("links every image to its detail page", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    await expect
      .element(page.getByRole("link", { name: "a.png" }))
      .toHaveAttribute("href", "/items/a");
    await expect
      .element(page.getByRole("link", { name: "Image" }))
      .toHaveAttribute("href", "/items/c");
  });

  it("moves focus between images with j/k and the arrow keys", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    press("j");
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
    press("ArrowDown");
    await expect.element(page.getByRole("link", { name: "b.png" })).toHaveFocus();
    press("k");
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
    press("ArrowUp");
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
  });

  it("opens the selected image with Enter when focus has left the grid", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    press("j");
    press("j");
    (document.activeElement as HTMLElement).blur();
    press("Enter");
    expect(mocks.goto).toHaveBeenCalledWith("/items/b");
  });

  it("leaves Enter to a focused link and to other focused controls", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    press("j");
    expect(registry.list().some((action) => action.id === "grid.open")).toBe(true);
    const outside = document.createElement("div");
    outside.tabIndex = 0;
    document.body.append(outside);
    outside.focus();
    expect(registry.list().some((action) => action.id === "grid.open")).toBe(false);
    outside.remove();
  });

  it("does nothing on Enter before an image is selected", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    press("Enter");
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("changes page with h/l and the left/right arrows", async () => {
    render(ImageGrid, { images, page: 2, pages: 3 });
    press("h");
    expect(mocks.goto).toHaveBeenLastCalledWith("/");
    press("ArrowRight");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=3");
  });

  it("does not page past the ends", async () => {
    render(ImageGrid, { images, page: 1, pages: 1 });
    press("h");
    press("l");
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("lists its actions with clear labels", async () => {
    render(ImageGrid, { images, page: 2, pages: 3 });
    const labels = registry.list().map((action) => action.label);
    expect(labels).toEqual(
      expect.arrayContaining(["Next image", "Previous image", "Newer page", "Older page"]),
    );
  });
});
