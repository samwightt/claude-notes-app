import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import ImageGrid from "./ImageGrid.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string) => Promise<void>>(),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
  trashMany: vi.fn<(ids: string[]) => Promise<boolean>>(),
  tagMany: vi.fn<(ids: string[], name: string) => Promise<boolean>>(),
  groupImages: vi.fn<(ids: string[]) => Promise<boolean>>(),
}));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));
vi.mock("./bulk.js", () => ({
  trashMany: mocks.trashMany,
  tagMany: mocks.tagMany,
  groupImages: mocks.groupImages,
}));

const items = [
  { id: "a", kind: "image" as const, name: "a.png" },
  { id: "b", kind: "image" as const, name: "b.png" },
  { id: "n", kind: "note" as const, name: "Memo", excerpt: "Memo" },
];

const press = (key: string) =>
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));

async function tap(locator: { element: () => Element }) {
  (locator.element() as HTMLElement).click();
  await new Promise((resolve) => setTimeout(resolve, 0));
}

const props = { items, page: 1, pages: 1, knownTags: ["trip"] };

describe("grid quick actions", () => {
  beforeEach(() => {
    mocks.goto.mockReset();
    mocks.setTrashed.mockReset().mockResolvedValue(true);
    mocks.trashMany.mockReset().mockResolvedValue(true);
    mocks.tagMany.mockReset().mockResolvedValue(true);
    mocks.groupImages.mockReset().mockResolvedValue(true);
  });

  it("gives every tile a bar with select, tag, trash and, for images, group", async () => {
    render(ImageGrid, props);
    await expect.element(page.getByRole("checkbox", { name: "Select a.png" })).toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Tag a.png" })).toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Group a.png" })).toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Trash Memo" })).toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Group Memo" })).not.toBeInTheDocument();
  });

  it("shows the bar while a tile is hovered or focused and hides it otherwise", async () => {
    render(ImageGrid, props);
    const bar = page.getByRole("group", { name: "Actions for a.png" }).element();
    expect(getComputedStyle(bar).opacity).toBe("0");
    await page.getByRole("link", { name: "a.png" }).hover({ force: true });
    await vi.waitFor(() => expect(getComputedStyle(bar).opacity).toBe("1"));
    (document.activeElement as HTMLElement | null)?.blur();
    press("Home");
    await vi.waitFor(() => expect(getComputedStyle(bar).opacity).toBe("1"));
  });

  it("shows the bar after a long press on touch", async () => {
    render(ImageGrid, props);
    const tile = document.querySelector("li")!;
    const bar = page.getByRole("group", { name: "Actions for a.png" }).element();
    tile.dispatchEvent(new PointerEvent("pointerdown", { pointerType: "touch", bubbles: true }));
    await vi.waitFor(() => expect(tile.classList.contains("pressed")).toBe(true), {
      timeout: 2000,
    });
    expect(getComputedStyle(bar).opacity).toBe("1");
  });

  it("selects tiles, shows the count and clears the selection", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select Memo" }));
    await expect.element(page.getByRole("status")).toHaveTextContent("2 selected");
    await tap(page.getByRole("button", { name: "Clear selection" }));
    await expect.element(page.getByRole("toolbar", { name: "Selection" })).not.toBeInTheDocument();
  });

  it("selects the current item with x and clears with Escape", async () => {
    render(ImageGrid, props);
    press("l");
    press("x");
    await expect.element(page.getByRole("status")).toHaveTextContent("1 selected");
    press("Escape");
    await expect.element(page.getByRole("toolbar", { name: "Selection" })).not.toBeInTheDocument();
  });

  it("trashes one tile through the single-item flow", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("button", { name: "Trash b.png" }));
    expect(mocks.setTrashed).toHaveBeenCalledWith("b", true);
    expect(mocks.trashMany).not.toHaveBeenCalled();
  });

  it("trashes the whole selection from a selected tile, the bar and Delete", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    await tap(page.getByRole("button", { name: "Trash a.png" }));
    expect(mocks.trashMany).toHaveBeenLastCalledWith(["a", "b"]);
    await expect.element(page.getByRole("toolbar", { name: "Selection" })).not.toBeInTheDocument();

    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select Memo" }));
    await tap(page.getByRole("button", { name: "Move to trash" }));
    expect(mocks.trashMany).toHaveBeenLastCalledWith(["a", "n"]);

    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    await tap(page.getByRole("checkbox", { name: "Select Memo" }));
    press("Delete");
    expect(mocks.trashMany).toHaveBeenLastCalledWith(["b", "n"]);
  });

  it("tags the selection with the typed name", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("button", { name: "Tag…" }));
    await page.getByRole("combobox", { name: "Tag name" }).fill(" trip ");
    await tap(page.getByRole("button", { name: "Apply" }));
    expect(mocks.tagMany).toHaveBeenCalledWith(["a"], "trip");
    await expect.element(page.getByRole("toolbar", { name: "Selection" })).not.toBeInTheDocument();
  });

  it("starts tagging from a tile's Tag button, selecting it first", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("button", { name: "Tag Memo" }));
    await expect.element(page.getByRole("status")).toHaveTextContent("1 selected");
    await expect.element(page.getByRole("combobox", { name: "Tag name" })).toHaveFocus();
  });

  it("groups two or more selected images and offers Group only then", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await expect
      .element(page.getByRole("button", { name: "Group", exact: true }))
      .not.toBeInTheDocument();
    await tap(page.getByRole("checkbox", { name: "Select Memo" }));
    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    await tap(page.getByRole("button", { name: "Group", exact: true }));
    expect(mocks.groupImages).toHaveBeenCalledWith(["a", "b"]);
  });

  it("adds a tile to the group of the selected images from its Group button", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("button", { name: "Group b.png" }));
    expect(mocks.groupImages).toHaveBeenCalledWith(["a", "b"]);
  });

  it("registers the selection actions so the help lists them", async () => {
    render(ImageGrid, props);
    press("l");
    const ids = registry.list().map((action) => action.id);
    expect(ids).toEqual(expect.arrayContaining(["grid.select", "grid.tag"]));
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    expect(registry.list().map((action) => action.id)).toEqual(
      expect.arrayContaining(["grid.group", "grid.clear-selection"]),
    );
  });

  it("moves from the tile that holds focus when a bar button is focused", async () => {
    render(ImageGrid, props);
    (page.getByRole("button", { name: "Tag b.png" }).element() as HTMLElement).focus();
    press("l");
    await expect.element(page.getByRole("link", { name: /Memo/ })).toHaveFocus();
  });

  it("trashes the focused tile, not the selection, when the focused tile is not selected", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select Memo" }));
    (page.getByRole("link", { name: "b.png" }).element() as HTMLElement).focus();
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("b", true);
    expect(mocks.trashMany).not.toHaveBeenCalled();
  });

  it("keeps the selection when trashing fails", async () => {
    mocks.trashMany.mockResolvedValue(false);
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    await tap(page.getByRole("button", { name: "Move to trash" }));
    await expect.element(page.getByRole("status")).toHaveTextContent("2 selected");
  });

  it("does not reopen the tag field for the next selection", async () => {
    render(ImageGrid, props);
    await tap(page.getByRole("checkbox", { name: "Select a.png" }));
    await tap(page.getByRole("button", { name: "Tag…" }));
    await tap(page.getByRole("button", { name: "Clear selection" }));
    await tap(page.getByRole("checkbox", { name: "Select b.png" }));
    await expect.element(page.getByRole("combobox", { name: "Tag name" })).not.toBeInTheDocument();
  });

  it("leaves the bar controls out of the tab order", async () => {
    render(ImageGrid, props);
    const buttons = page.getByRole("button", { name: "Trash a.png" }).element();
    expect(buttons.getAttribute("tabindex")).toBe("-1");
  });

  it("does not keep a selected tile's bar over its caption", async () => {
    render(ImageGrid, {
      ...props,
      items: [
        {
          id: "l",
          kind: "link" as const,
          url: "https://example.com",
          host: "example.com",
          title: "Pending post",
          siteName: null,
          status: "pending" as const,
          hasImage: false,
          hasFavicon: false,
        },
      ],
    });
    await tap(page.getByRole("checkbox", { name: "Select Pending post" }));
    const bar = page.getByRole("group", { name: "Actions for Pending post" }).element();
    expect(getComputedStyle(bar).opacity).toBe("0");
  });
});
