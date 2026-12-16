import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import { rowsFromRects } from "./justify.js";
import ImageGrid from "./ImageGrid.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string) => Promise<void>>(),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
}));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));

const images = [
  { id: "a", kind: "image" as const, name: "a.png" },
  { id: "b", kind: "image" as const, name: "b.png" },
  { id: "c", kind: "image" as const, name: null },
];

const link = (overrides: Record<string, unknown> = {}) => ({
  id: "l",
  kind: "link" as const,
  url: "https://example.com/post",
  host: "example.com",
  title: "A fine post",
  siteName: "Example",
  status: "ready" as const,
  hasImage: false,
  hasFavicon: false,
  ...overrides,
});

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const many = Array.from({ length: 60 }, (_, index) => ({
  id: `i${index}`,
  kind: "image" as const,
  name: `i${index}.png`,
}));

function tileRects(list: Element) {
  return [...list.querySelectorAll("li")].map((li) => {
    const { left, top, width, height } = li.getBoundingClientRect();
    return { left, top, width, height };
  });
}

function perRow(list: Element) {
  return rowsFromRects(tileRects(list))[0].length;
}

describe("ImageGrid", () => {
  beforeEach(() => {
    mocks.goto.mockReset();
    mocks.setTrashed.mockReset().mockResolvedValue(true);
  });
  afterEach(() => page.viewport(414, 896));

  it("fits at least two tiles per row on a phone without horizontal scroll", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    expect(perRow(list)).toBeGreaterThanOrEqual(2);
    expect(list.scrollWidth).toBeLessThanOrEqual(list.clientWidth);
  });

  it("adds tiles to a row as the viewport widens", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    const phone = perRow(list);
    await page.viewport(1500, 700);
    expect(perRow(list)).toBeGreaterThan(phone);
  });

  it("fills full rows to the list width, keeps each tile's ratio and leaves the last row short", async () => {
    await page.viewport(900, 700);
    const mixed = Array.from({ length: 23 }, (_, index) => ({
      id: `m${index}`,
      kind: "image" as const,
      name: `m${index}.png`,
      ratio: [0.75, 1, 1.5, 2, 1.33][index % 5],
    }));
    render(ImageGrid, { items: mixed, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    const rects = tileRects(list);
    const rows = rowsFromRects(rects);
    const style = getComputedStyle(list);
    const inner = list.getBoundingClientRect().right - Number.parseFloat(style.paddingRight);
    expect(rows.length).toBeGreaterThan(2);
    for (const row of rows.slice(0, -1)) {
      const last = rects[row.at(-1)!];
      expect(Math.abs(last.left + last.width - inner)).toBeLessThan(1.5);
    }
    const lastRow = rows.at(-1)!;
    const end = rects[lastRow.at(-1)!];
    expect(end.left + end.width).toBeLessThan(inner - 20);
    for (const [index, rect] of rects.entries()) {
      expect(Math.abs(rect.width / rect.height / mixed[index].ratio - 1)).toBeLessThan(0.03);
    }
  });

  it("sizes rows from the --tile-min token", async () => {
    await page.viewport(1500, 700);
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")! as HTMLElement;
    const before = tileRects(list)[0].height;
    list.style.setProperty("--tile-min", "300px");
    expect(tileRects(list)[0].height).toBeGreaterThan(before * 2);
  });

  it("gives tiles without known dimensions a sensible ratio", async () => {
    await page.viewport(900, 700);
    render(ImageGrid, { items: images.slice(0, 1), page: 1, pages: 1 });
    const [rect] = tileRects(document.querySelector("ul")!);
    expect(rect.width / rect.height).toBeCloseTo(4 / 3, 1);
  });

  it("moves j and k by a row and h and l by a tile", async () => {
    await page.viewport(375, 700);
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    const columns = perRow(document.querySelector("ul")!);
    expect(columns).toBeGreaterThanOrEqual(2);
    press("l");
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
    press("l");
    await expect.element(page.getByRole("link", { name: "i1.png" })).toHaveFocus();
    press("j");
    await expect.element(page.getByRole("link", { name: `i${1 + columns}.png` })).toHaveFocus();
    press("ArrowDown");
    await expect.element(page.getByRole("link", { name: `i${1 + 2 * columns}.png` })).toHaveFocus();
    press("k");
    press("ArrowUp");
    await expect.element(page.getByRole("link", { name: "i1.png" })).toHaveFocus();
    press("h");
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
    press("ArrowRight");
    await expect.element(page.getByRole("link", { name: "i1.png" })).toHaveFocus();
    press("ArrowLeft");
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
  });

  it("changes the row step when the viewport resizes and keeps the same tile", async () => {
    await page.viewport(1500, 700);
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    const wide = perRow(list);
    press("l");
    press("j");
    await expect.element(page.getByRole("link", { name: `i${wide}.png` })).toHaveFocus();
    await page.viewport(375, 700);
    const narrow = perRow(list);
    expect(narrow).toBeLessThan(wide);
    await expect.element(page.getByRole("link", { name: `i${wide}.png` })).toHaveFocus();
    press("k");
    const up = Number(document.activeElement!.getAttribute("href")!.replace("/items/i", ""));
    expect(up).toBeLessThan(wide);
    expect(up).toBeGreaterThanOrEqual(wide - narrow - 1);
  });

  it("moves vertically to the nearest tile across rows of uneven width", async () => {
    await page.viewport(900, 700);
    const mixed = [2, 1, 1, 0.75, 2, 1.5, 1, 1, 0.75, 2, 1, 1].map((ratio, index) => ({
      id: `u${index}`,
      kind: "image" as const,
      name: `u${index}.png`,
      ratio,
    }));
    render(ImageGrid, { items: mixed, page: 1, pages: 1 });
    const list = document.querySelector("ul")!;
    const rects = tileRects(list);
    const rows = rowsFromRects(rects);
    expect(rows.length).toBeGreaterThan(1);
    press("l");
    const start = rows[0][0];
    press("j");
    const landed = Number(document.activeElement!.getAttribute("href")!.replace("/items/u", ""));
    expect(rows[1]).toContain(landed);
    const centre = (index: number) => rects[index].left + rects[index].width / 2;
    const best = Math.min(...rows[1].map((index) => Math.abs(centre(index) - centre(start))));
    expect(Math.abs(centre(landed) - centre(start))).toBe(best);
    press("k");
    expect(rows[0]).toContain(
      Number(document.activeElement!.getAttribute("href")!.replace("/items/u", "")),
    );
  });

  it("keeps the active filter when turning the page with the keyboard", async () => {
    render(ImageGrid, { items: many, page: 2, pages: 3, query: "tag=cats&sort=oldest" });
    press("PageDown");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?tag=cats&sort=oldest&page=3");
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledTimes(1));
    press("PageUp");
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledTimes(2));
    expect(mocks.goto).toHaveBeenLastCalledWith("/?tag=cats&sort=oldest");
  });

  it("jumps to the first and last image with Home and End", async () => {
    render(ImageGrid, { items: many, page: 1, pages: 1 });
    press("End");
    await expect.element(page.getByRole("link", { name: "i59.png" })).toHaveFocus();
    press("Home");
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
  });

  it("tells a processing thumbnail from one whose generation failed", async () => {
    render(ImageGrid, {
      items: [
        { id: "p", kind: "image" as const, name: "p.png" },
        { id: "f", kind: "image" as const, name: "f.png", thumbnailFailed: true },
      ],
      page: 1,
      pages: 1,
    });
    for (const img of document.querySelectorAll("img")) img.dispatchEvent(new Event("error"));
    await expect
      .element(page.getByRole("img", { name: "Thumbnail processing" }))
      .toBeInTheDocument();
    await expect
      .element(page.getByRole("img", { name: "Thumbnail unavailable" }))
      .toBeInTheDocument();
  });

  it("shows a group as one cell with its cover and a count badge", async () => {
    render(ImageGrid, {
      items: [{ id: "g", kind: "set" as const, name: "Trip", count: 4, coverId: "m1" }, ...images],
      page: 1,
      pages: 1,
    });
    const tile = page.getByRole("link", { name: "Trip, 4 images" });
    await expect.element(tile).toHaveAttribute("href", "/items/g");
    await expect.element(tile.getByText("4")).toHaveClass("count");
    expect(tile.element().querySelector("img")?.getAttribute("src")).toBe("/items/m1/thumbnail");
    await expect
      .element(page.getByRole("group", { name: "Actions for Trip" }))
      .not.toBeInTheDocument();
  });

  it("does not offer to trash a selected group", async () => {
    render(ImageGrid, {
      items: [{ id: "g", kind: "set" as const, name: "Trip", count: 1, coverId: "m1" }],
      page: 1,
      pages: 1,
    });
    press("j");
    await settle();
    press("Delete");
    expect(mocks.setTrashed).not.toHaveBeenCalled();
  });

  it("links every image to its detail page", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    await expect
      .element(page.getByRole("link", { name: "a.png" }))
      .toHaveAttribute("href", "/items/a");
    await expect
      .element(page.getByRole("link", { name: "Untitled image" }))
      .toHaveAttribute("href", "/items/c");
  });

  it("shows a note as a text tile that links to its detail page", async () => {
    render(ImageGrid, {
      items: [{ id: "n", kind: "note", name: "Shopping list", excerpt: "milk\neggs" }, ...images],
      page: 1,
      pages: 1,
    });
    const tile = page.getByRole("link", { name: "Note Shopping list milk eggs" });
    await expect.element(tile).toHaveAttribute("href", "/items/n");
    await expect.element(tile.getByText("Shopping list")).toHaveClass("note-title");
    await expect.element(tile.getByText(/milk/)).toHaveClass("excerpt");
  });

  it("omits the body for a one-line note and marks notes and links but not images", async () => {
    render(ImageGrid, {
      items: [{ id: "n", kind: "note", name: "Memo", excerpt: "" }, link(), ...images],
      page: 1,
      pages: 1,
    });
    expect(document.querySelectorAll(".excerpt")).toHaveLength(0);
    const markers = [...document.querySelectorAll(".kind")].map((el) => el.textContent);
    expect(markers).toEqual(["Note", "Link"]);
    expect(document.querySelectorAll(".kind[aria-hidden='true']")).toHaveLength(1);
  });

  it("links a link tile to its detail page and offers the original in a new tab", async () => {
    render(ImageGrid, { items: [link()], page: 1, pages: 1 });
    await expect
      .element(page.getByRole("link", { name: "A fine post", exact: true }))
      .toHaveAttribute("href", "/items/l");
    const original = page.getByRole("link", { name: "Open A fine post in a new tab" });
    await expect.element(original).toHaveAttribute("href", "https://example.com/post");
    await expect.element(original).toHaveAttribute("target", "_blank");
    await expect.element(original).toHaveAttribute("rel", "noopener noreferrer");
  });

  it("names pending and failed links by their state", async () => {
    render(ImageGrid, {
      items: [
        link({ id: "p", title: null, status: "pending" }),
        link({ id: "f", title: null, host: "bad.example", status: "failed" }),
      ],
      page: 1,
      pages: 1,
    });
    await expect
      .element(page.getByRole("link", { name: "example.com, preview pending" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "bad.example, preview unavailable" }))
      .toBeVisible();
  });

  it("reaches link tiles with arrow and vim keys, between other tiles", async () => {
    render(ImageGrid, { items: [images[0], link(), images[1]], page: 1, pages: 1 });
    press("l");
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
    press("l");
    await expect.element(page.getByRole("link", { name: "A fine post" })).toHaveFocus();
    press("ArrowRight");
    await expect.element(page.getByRole("link", { name: "b.png" })).toHaveFocus();
    press("h");
    press("h");
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
  });

  it("opens the selected link's detail page with Enter", async () => {
    render(ImageGrid, { items: [link()], page: 1, pages: 1 });
    press("Home");
    (document.activeElement as HTMLElement).blur();
    press("Enter");
    expect(mocks.goto).toHaveBeenCalledWith("/items/l");
  });

  it("opens the selected link's original page in a new tab with o", async () => {
    render(ImageGrid, { items: [link(), images[0]], page: 1, pages: 1 });
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    press("Home");
    press("o");
    expect(open).toHaveBeenCalledWith("https://example.com/post", "_blank", "noopener,noreferrer");
    open.mockClear();
    press("l");
    press("o");
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it("moves a selected link to the trash with Delete", async () => {
    render(ImageGrid, { items: [link()], page: 1, pages: 1 });
    press("Home");
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("l", true);
  });

  it("moves a selected note to the trash with Delete", async () => {
    render(ImageGrid, {
      items: [{ id: "n", kind: "note", name: "Memo", excerpt: "Memo" }],
      page: 1,
      pages: 1,
    });
    press("Home");
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("n", true);
  });

  it("opens the selected image with Enter when focus has left the grid", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("l");
    press("l");
    (document.activeElement as HTMLElement).blur();
    press("Enter");
    expect(mocks.goto).toHaveBeenCalledWith("/items/b");
  });

  it("leaves Enter to a focused link and to other focused controls", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("l");
    expect(registry.list().some((action) => action.id === "grid.open")).toBe(true);
    const outside = document.createElement("div");
    outside.tabIndex = 0;
    document.body.append(outside);
    outside.focus();
    expect(registry.list().some((action) => action.id === "grid.open")).toBe(false);
    outside.remove();
  });

  it("does nothing on Enter before an image is selected", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("Enter");
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("pages with PageUp and PageDown", async () => {
    render(ImageGrid, { items: images, page: 2, pages: 3 });
    press("PageUp");
    expect(mocks.goto).toHaveBeenLastCalledWith("/");
    await settle();
    press("PageDown");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=3");
  });

  it("turns the page when moving past the first or last image", async () => {
    render(ImageGrid, { items: images, page: 2, pages: 3 });
    press("l");
    press("End");
    press("ArrowRight");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=3");
    await settle();
    press("Home");
    press("h");
    expect(mocks.goto).toHaveBeenLastCalledWith("/");
  });

  it("lands on the last image of the newer page when moving left off the first", async () => {
    mocks.goto.mockResolvedValue();
    const view = await render(ImageGrid, { items: many, page: 2, pages: 2 });
    press("Home");
    press("h");
    await view.rerender({ items: many, page: 1, pages: 2 });
    await expect.element(page.getByRole("link", { name: "i59.png" })).toHaveFocus();
  });

  it("lands on the first image of the older page when moving right off the last", async () => {
    mocks.goto.mockResolvedValue();
    const view = await render(ImageGrid, { items: many, page: 1, pages: 2 });
    press("End");
    press("l");
    await view.rerender({ items: many.slice(0, 5), page: 2, pages: 2 });
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
  });

  it("turns to the last item of the newer page when moving up off the top row", async () => {
    await page.viewport(375, 700);
    mocks.goto.mockResolvedValue();
    const view = await render(ImageGrid, { items: many, page: 2, pages: 3 });
    press("l");
    press("l");
    press("k");
    expect(mocks.goto).toHaveBeenLastCalledWith("/");
    await view.rerender({ items: many, page: 1, pages: 3 });
    await expect.element(page.getByRole("link", { name: "i59.png" })).toHaveFocus();
  });

  it("turns to the older page when moving down off the bottom row", async () => {
    mocks.goto.mockResolvedValue();
    render(ImageGrid, { items: many, page: 1, pages: 3 });
    press("End");
    press("j");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=2");
  });

  it("turns one page at a time while a navigation is pending", async () => {
    let finish!: () => void;
    mocks.goto.mockReturnValue(new Promise<void>((resolve) => (finish = resolve)));
    render(ImageGrid, { items: images, page: 2, pages: 4 });
    press("End");
    press("l");
    press("l");
    press("l");
    expect(mocks.goto).toHaveBeenCalledTimes(1);
    finish();
    await vi.waitFor(() => {
      press("l");
      expect(mocks.goto).toHaveBeenCalledTimes(2);
    });
  });

  it("ignores movement keys on an empty grid", async () => {
    render(ImageGrid, { items: [], page: 1, pages: 1 });
    for (const key of ["j", "k", "h", "l", "Home", "End"]) press(key);
    expect(mocks.goto).not.toHaveBeenCalled();
    expect(registry.list().some((action) => action.id === "grid.first")).toBe(false);
  });

  it("starts from the first image again after the page changes", async () => {
    const view = await render(ImageGrid, { items: images, page: 1, pages: 2 });
    press("End");
    await view.rerender({ items: many.slice(0, 5), page: 2, pages: 2 });
    press("j");
    await expect.element(page.getByRole("link", { name: "i0.png" })).toHaveFocus();
  });

  it("does not page past the ends", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("PageUp");
    press("PageDown");
    press("End");
    press("l");
    press("Home");
    press("h");
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("lists its actions with clear labels", async () => {
    render(ImageGrid, { items: images, page: 2, pages: 3 });
    const labels = registry.list().map((action) => action.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Move left (newer page at the first item)",
        "Move right (older page at the last item)",
        "Move up a row (newer page from the top row)",
        "Move down a row (older page from the bottom row)",
        "First item",
        "Last item",
        "Newer page",
        "Older page",
      ]),
    );
  });

  it("moves the selected image to the trash with Delete", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("l");
    press("l");
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("b", true);
  });

  it("does not offer trashing before an image is selected", async () => {
    render(ImageGrid, { items: images, page: 1, pages: 1 });
    press("Delete");
    expect(mocks.setTrashed).not.toHaveBeenCalled();
  });
});

describe("ImageGrid table view", () => {
  const rows = [
    { id: "a", kind: "image" as const, name: "a.png", createdAt: "2026-01-02T12:00:00Z" },
    {
      id: "n",
      kind: "note" as const,
      name: "Memo",
      excerpt: "Memo",
      createdAt: "2026-01-01T12:00:00Z",
    },
    link({ createdAt: "2025-12-31T12:00:00Z" }),
  ];

  beforeEach(() => {
    mocks.goto.mockReset();
    mocks.goto.mockResolvedValue();
    mocks.setTrashed.mockReset();
  });

  afterEach(() => page.viewport(414, 896));

  it("shows title, kind and date for every item", async () => {
    await page.viewport(1000, 700);
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    await expect.element(page.getByRole("link", { name: "a.png" })).toBeVisible();
    await expect.element(page.getByText("A fine post")).toBeVisible();
    await expect.element(page.getByText("Image", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Note", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Link", { exact: true })).toBeVisible();
    await expect.element(page.getByText(/Jan 2, 2026|2 Jan 2026/)).toBeVisible();
  });

  it("links each row to its item and keeps the open-original link for links", async () => {
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    await expect
      .element(page.getByRole("link", { name: "a.png" }))
      .toHaveAttribute("href", "/items/a");
    await expect
      .element(page.getByRole("link", { name: "Open A fine post in a new tab" }))
      .toHaveAttribute("href", "https://example.com/post");
  });

  it("moves between rows with arrow and vim keys and opens the selected row", async () => {
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    press("ArrowDown");
    await settle();
    press("j");
    await settle();
    await expect.element(page.getByRole("link", { name: "Memo" })).toHaveFocus();
    press("k");
    await settle();
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
    press("Enter");
    expect(mocks.goto).toHaveBeenCalledWith("/items/a");
  });

  it("treats left and right as previous and next row", async () => {
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    press("l");
    await settle();
    press("ArrowRight");
    await settle();
    await expect.element(page.getByRole("link", { name: /Memo/ })).toHaveFocus();
    press("h");
    await settle();
    await expect.element(page.getByRole("link", { name: "a.png" })).toHaveFocus();
  });

  it("trashes the selected row like the grid does", async () => {
    mocks.setTrashed.mockResolvedValue(true);
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    press("ArrowDown");
    await settle();
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("a", true);
  });

  it("shows a group row with its name, item count and kind", async () => {
    await page.viewport(1000, 700);
    render(ImageGrid, {
      items: [
        {
          id: "g",
          kind: "set" as const,
          name: "Trip",
          count: 3,
          coverId: "a",
          createdAt: "2026-01-02T12:00:00Z",
        },
      ],
      page: 1,
      pages: 1,
      view: "table",
    });
    await expect.element(page.getByText("Trip (3)")).toBeVisible();
    await expect.element(page.getByText("Group", { exact: true })).toBeVisible();
  });

  it("puts the group's stacked shadow on the thumbnail, not on the row text", async () => {
    await page.viewport(1000, 700);
    render(ImageGrid, {
      items: [{ id: "g", kind: "set" as const, name: "Trip", count: 3, coverId: "a" }],
      page: 1,
      pages: 1,
      view: "table",
    });
    const li = document.querySelector("li")!;
    const row = document.querySelector("a.set")!;
    const thumb = document.querySelector(".thumb:not(.head .thumb)")!;
    expect(getComputedStyle(li).filter).toBe("none");
    expect(getComputedStyle(row).filter).toBe("none");
    expect(getComputedStyle(thumb).filter).toContain("drop-shadow");
  });

  it("hides kind and date on narrow screens", async () => {
    render(ImageGrid, { items: rows, page: 1, pages: 1, view: "table" });
    await expect.element(page.getByText("Image", { exact: true })).not.toBeVisible();
  });

  it("falls back to the host for untitled links and a label for untitled images", async () => {
    render(ImageGrid, {
      items: [link({ title: null }), { id: "x", kind: "image" as const, name: null }],
      page: 1,
      pages: 1,
      view: "table",
    });
    await expect.element(page.getByText("example.com", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Untitled image")).toBeVisible();
  });

  it("keeps the group's stacked shadow on the tile in the grid view", async () => {
    render(ImageGrid, {
      items: [{ id: "g", kind: "set" as const, name: "Trip", count: 3, coverId: "a" }],
      page: 1,
      pages: 1,
    });
    expect(getComputedStyle(document.querySelector("li")!).filter).toBe("none");
    expect(getComputedStyle(document.querySelector("a.set")!).filter).toContain("drop-shadow");
  });

  it("renders tiles, not rows, in the grid view", async () => {
    render(ImageGrid, { items: rows, page: 1, pages: 1 });
    await expect.element(page.getByText("Kind")).not.toBeInTheDocument();
  });
});
