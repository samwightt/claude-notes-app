import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { flushSync } from "svelte";
import Thumbnail from "./Thumbnail.svelte";

const img = () => page.getByRole("presentation");
const pending = () => page.getByTestId("thumbnail-pending");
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

  it("shows a processing skeleton with an accessible name while the thumbnail is missing", async () => {
    render(Thumbnail, { id: uniqueId(), failed: false });
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(pending()).toBeInTheDocument();
    await expect
      .element(page.getByRole("img", { name: "Thumbnail processing" }))
      .toBeInTheDocument();
    await expect.element(placeholder()).not.toBeInTheDocument();
    await expect.element(img()).not.toBeInTheDocument();
  });

  it("keeps the unavailable placeholder when the caller does not know the failure state", async () => {
    render(Thumbnail, { id: uniqueId() });
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(placeholder()).toBeInTheDocument();
    await expect.element(pending()).not.toBeInTheDocument();
  });

  it("shows a distinct unavailable placeholder with a warning mark when generation failed", async () => {
    render(Thumbnail, { id: uniqueId(), failed: true });
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(placeholder()).toBeInTheDocument();
    await expect
      .element(page.getByRole("img", { name: "Thumbnail unavailable" }))
      .toBeInTheDocument();
    await expect.element(placeholder().getByText("!")).toBeInTheDocument();
    await expect.element(pending()).not.toBeInTheDocument();
  });

  it("tries the thumbnail again when told to retry", async () => {
    const props = $state({ id: uniqueId(), retry: [] as unknown, failed: false });
    render(Thumbnail, props);
    (await img().element()).dispatchEvent(new Event("error"));
    await expect.element(pending()).toBeInTheDocument();

    props.retry = [];
    flushSync();
    await expect.element(img()).toHaveClass("loaded");
    await expect.element(placeholder()).not.toBeInTheDocument();
  });
});
