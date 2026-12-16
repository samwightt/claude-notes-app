import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Thumbnail from "./Thumbnail.svelte";

describe("Thumbnail", () => {
  it("points at the item's thumbnail route", async () => {
    render(Thumbnail, { id: "abc", name: "cat.png" });
    await expect
      .element(page.getByRole("img", { name: "cat.png" }))
      .toHaveAttribute("src", "/items/abc/thumbnail");
  });

  it("shows a placeholder when the thumbnail 404s", async () => {
    render(Thumbnail, { id: "missing", name: "cat.png" });
    const img = page.getByRole("img", { name: "cat.png" });
    (img.element() as HTMLImageElement).dispatchEvent(new Event("error"));
    await expect.element(page.getByRole("img", { name: "cat.png" })).not.toHaveAttribute("src");
  });
});
