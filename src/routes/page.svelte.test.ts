import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Page from "./+page.svelte";

vi.mock("$app/navigation", () => ({
  invalidateAll: vi.fn<() => Promise<void>>(),
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  goto: vi.fn<() => Promise<void>>(),
}));

const empty = {
  items: [],
  links: [],
  counts: { images: 0, notes: 0 },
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
        links: [],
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

  it("lists saved links instead of the empty state and keeps Add link in the toolbar", async () => {
    const links = [{ id: "1", url: "https://a.example/", title: "a.example", status: "pending" }];
    render(Page, { data: { ...empty, links } } as never);
    await expect.element(page.getByRole("link", { name: "a.example" })).toBeVisible();
    await expect.element(page.getByText("Nothing saved yet.")).not.toBeInTheDocument();
    expect(page.getByRole("button", { name: "Add link" }).elements()).toHaveLength(1);
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
  });
});
