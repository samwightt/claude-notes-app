import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import Page from "./+page.svelte";

vi.mock("$app/navigation", () => ({
  invalidateAll: vi.fn<() => Promise<void>>(),
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  goto: vi.fn<() => Promise<void>>(),
}));

const empty = {
  items: [],
  counts: { images: 0, notes: 0, links: 0 },
  total: 0,
  page: 1,
  pages: 1,
};

describe("library page", () => {
  it("shows the empty state with a single upload button", async () => {
    render(Page, { data: empty } as never);
    await expect.element(page.getByText("Nothing saved yet.")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Upload images" })).toBeVisible();
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
  });

  it("counts notes and images together in the header", async () => {
    render(Page, {
      data: {
        items: [
          { id: "n", kind: "note", name: "Memo", excerpt: "Memo" },
          { id: "i", kind: "image", name: "a.png" },
        ],
        counts: { images: 1, notes: 1 },
        total: 2,
        page: 1,
        pages: 1,
      },
    } as never);
    await expect.element(page.getByText("2 items")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Memo" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "New note" })).toBeVisible();
  });

  it("opens the file chooser from the empty state button", async () => {
    render(Page, { data: empty } as never);
    const input = document.querySelector<HTMLInputElement>("[data-testid='upload-input']")!;
    const click = vi.spyOn(input, "click");
    await page.getByRole("button", { name: "Upload images" }).click();
    expect(click).toHaveBeenCalledOnce();
  });

  it("opens the file chooser from the header button on a populated board", async () => {
    render(Page, {
      data: {
        ...empty,
        items: [{ id: "i", kind: "image", name: "a.png" }],
        total: 1,
        counts: { images: 1, notes: 0, links: 0 },
      },
    } as never);
    const input = document.querySelector<HTMLInputElement>("[data-testid='upload-input']")!;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});
    await page.getByRole("button", { name: "Upload images" }).click();
    expect(click).toHaveBeenCalledOnce();
  });

  it("highlights the empty zone while files are dragged over the page", async () => {
    const { container } = await render(Page, { data: empty } as never);
    const data = new DataTransfer();
    data.items.add(new File(["x"], "a.png", { type: "image/png" }));
    document.body.dispatchEvent(
      new DragEvent("dragenter", { dataTransfer: data, bubbles: true, cancelable: true }),
    );
    await vi.waitFor(() => expect(container.querySelector(".zone.dragging")).not.toBeNull());
    await expect.element(page.getByText("Drop images to upload")).not.toBeInTheDocument();
  });

  it("offers Add link in the empty state, once", async () => {
    render(Page, { data: empty } as never);
    expect(page.getByRole("button", { name: "Add link" }).elements()).toHaveLength(1);
  });

  it("shows saved links in the grid instead of the empty state and keeps Add link in the actions strip", async () => {
    const link = {
      id: "1",
      kind: "link",
      url: "https://a.example/",
      host: "a.example",
      title: null,
      siteName: null,
      status: "pending",
      hasImage: false,
      hasFavicon: false,
    };
    render(Page, {
      data: { ...empty, items: [link], total: 1, counts: { images: 0, notes: 0, links: 1 } },
    } as never);
    await expect
      .element(page.getByRole("link", { name: "a.example, preview pending" }))
      .toBeVisible();
    await expect.element(page.getByText("1 link")).toBeVisible();
    await expect.element(page.getByText("Nothing saved yet.")).not.toBeInTheDocument();
    expect(page.getByRole("button", { name: "Add link" }).elements()).toHaveLength(1);
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
  });

  const board = (boardView: "grid" | "table") => ({
    boardView,
    items: [
      { id: "i", kind: "image", name: "a.png", createdAt: "2026-01-02T12:00:00Z" },
      { id: "n", kind: "note", name: "Memo", excerpt: "Memo", createdAt: "2026-01-01T12:00:00Z" },
    ],
    counts: { images: 1, notes: 1, links: 0 },
    total: 2,
    page: 1,
    pages: 1,
  });

  it("shows the stored view and switches it, saving the choice", async () => {
    const save = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 204 }));
    const screen = await render(Page, { data: board("grid") } as never);
    await expect
      .element(page.getByRole("button", { name: "Grid" }))
      .toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Table" }).click();
    await expect
      .element(page.getByRole("button", { name: "Table" }))
      .toHaveAttribute("aria-pressed", "true");
    await expect.element(page.getByText("Kind")).toBeInTheDocument();
    expect(save).toHaveBeenCalledWith(
      "/api/settings/board-view",
      expect.objectContaining({ body: '{"view":"table"}' }),
    );
    screen.unmount();
    save.mockRestore();
  });

  it("starts in table view when that is the stored view", async () => {
    render(Page, { data: board("table") } as never);
    await expect
      .element(page.getByRole("button", { name: "Table" }))
      .toHaveAttribute("aria-pressed", "true");
  });

  it("toggles the view with v and goes back when saving fails", async () => {
    const save = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 500 }));
    const screen = await render(Page, { data: board("grid") } as never);
    expect(registry.list().find((a) => a.id === "board.view.toggle")?.label).toBe(
      "Switch between grid and table view",
    );
    registry.dispatch("v");
    await vi.waitFor(() => expect(save).toHaveBeenCalled());
    await expect
      .element(page.getByRole("button", { name: "Grid" }))
      .toHaveAttribute("aria-pressed", "true");
    screen.unmount();
    save.mockRestore();
  });

  it("has no switch or shortcut when the library is empty", async () => {
    const screen = await render(Page, { data: { ...empty, boardView: "grid" } } as never);
    await expect.element(page.getByRole("group", { name: "Board view" })).not.toBeInTheDocument();
    expect(registry.dispatch("v")).toBe(false);
    screen.unmount();
  });

  it("puts Upload in the Library header and shows the range being viewed", async () => {
    const items = Array.from({ length: 3 }, (_, i) => ({
      id: String(i),
      kind: "image",
      name: `${i}.png`,
    }));
    render(Page, {
      data: {
        ...empty,
        items,
        counts: { images: 130, notes: 0, links: 0 },
        total: 130,
        page: 2,
        pages: 3,
      },
    } as never);
    await expect
      .element(page.getByRole("heading", { name: "Library 61–120 of 130 images" }))
      .toBeVisible();
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
  });

  it("keeps New note available in the empty state", async () => {
    render(Page, { data: empty } as never);
    await expect.element(page.getByRole("button", { name: "New note" })).toBeVisible();
    expect(page.getByRole("heading", { name: /Library/ }).element().textContent).not.toMatch(/of/);
  });
});
