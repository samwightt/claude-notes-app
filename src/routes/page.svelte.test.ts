import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../app.css";
import { openPanel } from "#lib/capture/open-panel.svelte.js";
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
  tag: null,
  tags: [] as { id: string; name: string; count: number }[],
  suggestions: [] as string[],
  query: "",
  density: "comfortable",
};

describe("library page", () => {
  afterEach(() => {
    openPanel.current = null;
    vi.unstubAllGlobals();
  });

  it("shows the tag bar and a message when a tag has no items", async () => {
    render(Page, {
      data: {
        ...empty,
        tag: "cats",
        tags: [{ id: "1", name: "cats", count: 0 }],
        query: "tag=cats",
      },
    } as never);
    await expect.element(page.getByText("Nothing is tagged “cats”.")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Clear filter" })).toBeVisible();
  });

  it("shows no results for a search without the date filter or the empty library state", async () => {
    render(Page, { data: { ...empty, search: "zebra", query: "q=zebra" } } as never);
    await expect.element(page.getByText("No results for “zebra”.")).toBeVisible();
    expect(page.getByText("Nothing saved yet.").elements()).toHaveLength(0);
    expect(page.getByText("Newest first").elements()).toHaveLength(0);
  });

  it("hides the tag bar while searching", async () => {
    render(Page, {
      data: {
        ...empty,
        search: "zebra",
        query: "q=zebra",
        tags: [{ id: "1", name: "cats", count: 2 }],
      },
    } as never);
    await expect.element(page.getByText("No results for “zebra”.")).toBeVisible();
    expect(page.getByRole("link", { name: /cats/ }).elements()).toHaveLength(0);
  });

  it("labels search results with their count and the query", async () => {
    render(Page, {
      data: {
        ...empty,
        search: "zebra",
        query: "q=zebra",
        total: 1,
        items: [{ id: "n", kind: "note", name: "Zebra", excerpt: "" }],
      },
    } as never);
    await expect.element(page.getByText("1 result for “zebra”")).toBeVisible();
  });

  it("shows the empty state with a single upload button", async () => {
    render(Page, { data: empty } as never);
    await expect.element(page.getByText("Nothing saved yet.")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Upload images" })).toBeVisible();
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
  });

  it("applies the stored density to the board and lets the user change it", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>().mockResolvedValue(new Response("{}")));
    render(Page, {
      data: { ...empty, density: "compact", items: [{ id: "i", kind: "image", name: "a" }] },
    } as never);
    const panel = () => document.querySelector("section.panel")!;
    expect(panel().getAttribute("data-density")).toBe("compact");
    await page.getByRole("button", { name: "Large" }).click();
    await expect.poll(() => panel().getAttribute("data-density")).toBe("large");
  });

  it("counts notes and images together in the header", async () => {
    render(Page, {
      data: {
        ...empty,
        items: [
          { id: "n", kind: "note", name: "Memo", excerpt: "" },
          { id: "i", kind: "image", name: "a.png" },
        ],
        counts: { images: 1, notes: 1 },
        total: 2,
        page: 1,
        pages: 1,
      },
    } as never);
    await expect.element(page.getByText("2 items")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Note Memo" })).toBeVisible();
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
    ...empty,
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

  it("keeps Add link and New note on one row and opens one panel at a time below them", async () => {
    render(Page, {
      data: {
        ...empty,
        items: [{ id: "i", kind: "image", name: "a.png" }],
        total: 1,
        counts: { images: 1, notes: 0, links: 0 },
      },
    } as never);
    const link = page.getByRole("button", { name: "Add link" });
    const note = page.getByRole("button", { name: "New note" });
    const before = [link.element().getBoundingClientRect(), note.element().getBoundingClientRect()];
    expect(before[0].top).toBe(before[1].top);

    registry.dispatch("a");
    const linkPanel = page.getByRole("form", { name: "Add a link" });
    await expect.element(linkPanel).toBeVisible();
    registry.dispatch("n");
    const notePanel = page.getByRole("form", { name: "New note" });
    await expect.element(notePanel).toBeVisible();
    await expect.element(linkPanel).not.toBeInTheDocument();

    const after = [link.element().getBoundingClientRect(), note.element().getBoundingClientRect()];
    expect(after.map((r) => [r.top, r.left])).toEqual(before.map((r) => [r.top, r.left]));
    expect(notePanel.element().getBoundingClientRect().top).toBeGreaterThanOrEqual(
      before[0].bottom,
    );

    registry.dispatch("Escape");
    await expect.element(notePanel).not.toBeInTheDocument();
  });

  it("offers both capture buttons in the empty state too", async () => {
    render(Page, { data: empty } as never);
    await expect.element(page.getByRole("button", { name: "Add link" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "New note" })).toBeVisible();
  });
});
