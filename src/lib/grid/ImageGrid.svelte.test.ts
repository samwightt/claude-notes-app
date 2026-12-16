import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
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

const many = Array.from({ length: 60 }, (_, index) => ({ id: `i${index}`, name: `i${index}.png` }));

function columnCount(list: Element) {
  return getComputedStyle(list).gridTemplateColumns.split(" ").length;
}

describe("ImageGrid", () => {
  beforeEach(() => mocks.goto.mockReset());
  afterEach(() => page.viewport(414, 896));

  it("shows at least three columns on a phone without horizontal scroll", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { images: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    expect(columnCount(list)).toBeGreaterThanOrEqual(3);
    expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
  });

  it("adds columns as the viewport widens", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { images: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    const phone = columnCount(list);
    await page.viewport(1500, 700);
    expect(columnCount(list)).toBeGreaterThan(phone);
  });

  it("sizes tiles from the --tile-min token", async () => {
    await page.viewport(1500, 700);
    render(ImageGrid, { images: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")! as HTMLElement;
    const before = columnCount(list);
    list.style.setProperty("--tile-min", "300px");
    expect(columnCount(list)).toBeLessThan(before);
  });

  it("keeps j and k moving through images in order whatever the column count", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { images: many, page: 1, pages: 1 });
    press("j");
    press("j");
    press("j");
    await expect.element(page.getByRole("link", { name: "i2.png" })).toHaveFocus();
    press("k");
    await expect.element(page.getByRole("link", { name: "i1.png" })).toHaveFocus();
  });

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
