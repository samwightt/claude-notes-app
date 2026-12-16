import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { flushSync } from "svelte";
import Thumbnail from "./Thumbnail.svelte";

function image() {
  return document.querySelector("img") as HTMLImageElement;
}

describe("Thumbnail", () => {
  it("points at the item's thumbnail route", () => {
    render(Thumbnail, { id: "abc" });
    expect(image().getAttribute("src")).toBe("/items/abc/thumbnail");
  });

  it("fades the image in once it has loaded", () => {
    render(Thumbnail, { id: "abc" });
    expect(image().classList.contains("loaded")).toBe(false);
    image().dispatchEvent(new Event("load"));
    flushSync();
    expect(image().classList.contains("loaded")).toBe(true);
  });

  it("shows a placeholder when the thumbnail 404s", async () => {
    render(Thumbnail, { id: "missing" });
    image().dispatchEvent(new Event("error"));
    await expect.element(page.getByTestId("thumbnail-placeholder")).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
  });

  it("tries the thumbnail again when told to retry", async () => {
    const props = $state({ id: "later", retry: [] as unknown });
    render(Thumbnail, props);
    image().dispatchEvent(new Event("error"));
    await expect.element(page.getByTestId("thumbnail-placeholder")).toBeInTheDocument();

    props.retry = [];
    flushSync();
    expect(document.querySelector("img")).not.toBeNull();
  });
});
