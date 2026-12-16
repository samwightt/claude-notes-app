import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { flushSync } from "svelte";
import Thumbnail from "./Thumbnail.svelte";

const img = () => page.getByRole("presentation");
const placeholder = () => page.getByTestId("thumbnail-placeholder");

let counter = 0;
const uniqueId = () => `thumb-${++counter}-${Math.random().toString(36).slice(2)}`;

describe("Thumbnail", () => {
  it("points at the item's thumbnail route", async () => {
    const id = uniqueId();
    render(Thumbnail, { id });
    await expect.element(img()).toHaveAttribute("src", `/items/${id}/thumbnail`);
  });

  it("fades the image in once it has loaded", async () => {
    render(Thumbnail, { id: uniqueId() });
    await expect.element(img()).toHaveClass("loaded");
  });

  it("shows a placeholder when the thumbnail fails to load", async () => {
    render(Thumbnail, { id: uniqueId() });
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(placeholder()).toBeInTheDocument();
    await expect.element(img()).not.toBeInTheDocument();
  });

  it("tries the thumbnail again when told to retry", async () => {
    const props = $state({ id: uniqueId(), retry: [] as unknown });
    render(Thumbnail, props);
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(placeholder()).toBeInTheDocument();

    props.retry = [];
    flushSync();
    await expect.element(img()).toHaveClass("loaded");
    await expect.element(placeholder()).not.toBeInTheDocument();
  });
});
