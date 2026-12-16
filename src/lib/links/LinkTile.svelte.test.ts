import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import LinkTile from "./LinkTile.svelte";
import type { LinkTileItem } from "./tile.js";

const base: LinkTileItem = {
  id: "l1",
  url: "https://www.example.com/post",
  host: "example.com",
  title: "A fine post",
  siteName: "Example",
  status: "ready",
  hasImage: true,
  hasFavicon: true,
};

const images = () => [...document.querySelectorAll("img")].map((img) => img.getAttribute("src"));

describe("LinkTile", () => {
  it("shows the preview image, favicon, title and site name when ready", async () => {
    render(LinkTile, { item: base });
    await expect.element(page.getByText("A fine post")).toBeVisible();
    await expect.element(page.getByText("Example")).toBeVisible();
    expect(images()).toEqual(["/items/l1/preview", "/items/l1/favicon"]);
  });

  it("falls back to the host and an initial without a title or image", async () => {
    render(LinkTile, {
      item: { ...base, title: null, siteName: null, hasImage: false, hasFavicon: false },
    });
    await expect.element(page.getByText("example.com").first()).toBeVisible();
    await expect.element(page.getByText("E", { exact: true })).toBeVisible();
    expect(images()).toEqual([]);
  });

  it("uses a large favicon when there is no preview image", async () => {
    render(LinkTile, { item: { ...base, hasImage: false } });
    expect(images()).toEqual(["/items/l1/favicon", "/items/l1/favicon"]);
  });

  it("shows a loading state while the fetch is pending", async () => {
    const { container } = await render(LinkTile, {
      item: { ...base, title: null, status: "pending", hasImage: false, hasFavicon: false },
    });
    await expect.element(page.getByText("Fetching…")).toBeVisible();
    expect(container.querySelector(".media.pending")).not.toBeNull();
  });

  it("marks a failed fetch but keeps the host readable", async () => {
    render(LinkTile, {
      item: { ...base, title: null, status: "failed", hasImage: false, hasFavicon: false },
    });
    await expect.element(page.getByTestId("link-failed")).toBeVisible();
    await expect.element(page.getByText("Preview unavailable")).toBeVisible();
    await expect.element(page.getByText("example.com", { exact: true })).toBeVisible();
  });

  it("names the host next to a failed link's title", async () => {
    render(LinkTile, { item: { ...base, status: "failed", hasImage: false, hasFavicon: false } });
    await expect.element(page.getByText("Unavailable · example.com")).toBeVisible();
  });

  it("drops an image that fails to load", async () => {
    render(LinkTile, { item: { ...base, hasFavicon: false } });
    const img = document.querySelector("img")!;
    img.dispatchEvent(new Event("error"));
    await expect.element(page.getByText("E", { exact: true })).toBeVisible();
    expect(document.querySelector("img")).toBeNull();
  });
});
