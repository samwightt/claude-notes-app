import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Page from "./+page.svelte";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));

const empty = { images: [], total: 0, page: 1, pages: 1 };

describe("library page", () => {
  it("shows the empty state with a single upload button", async () => {
    render(Page, { data: empty } as never);
    await expect.element(page.getByText("Nothing saved yet.")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Upload images" })).toBeVisible();
    expect(page.getByRole("button", { name: "Upload images" }).elements()).toHaveLength(1);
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
});
