import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Pagination from "./Pagination.svelte";

describe("Pagination", () => {
  it("renders nothing for a single page", async () => {
    render(Pagination, { page: 1, pages: 1 });
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
  });

  it("links numbered pages and marks the current one", async () => {
    render(Pagination, { page: 2, pages: 3 });
    await expect.element(page.getByRole("link", { name: "Page 1" })).toHaveAttribute("href", "/");
    await expect
      .element(page.getByRole("link", { name: "Page 3" }))
      .toHaveAttribute("href", "/?page=3");
    await expect
      .element(page.getByText("2", { exact: true }))
      .toHaveAttribute("aria-current", "page");
  });

  it("keeps the filter in every link", async () => {
    render(Pagination, { page: 2, pages: 3, query: "tag=cats" });
    await expect
      .element(page.getByRole("link", { name: "Page 1" }))
      .toHaveAttribute("href", "/?tag=cats");
    await expect
      .element(page.getByRole("link", { name: "Page 3" }))
      .toHaveAttribute("href", "/?tag=cats&page=3");
  });

  it("links Newer and Older around the current page", async () => {
    render(Pagination, { page: 2, pages: 3 });
    await expect.element(page.getByRole("link", { name: "Newer" })).toHaveAttribute("href", "/");
    await expect
      .element(page.getByRole("link", { name: "Older" }))
      .toHaveAttribute("href", "/?page=3");
  });

  it("has no Newer link on the first page", async () => {
    render(Pagination, { page: 1, pages: 2 });
    await expect.element(page.getByRole("link", { name: "Newer" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: "Older" })).toBeVisible();
  });

  it("has no Older link on the last page", async () => {
    render(Pagination, { page: 2, pages: 2 });
    await expect.element(page.getByRole("link", { name: "Older" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("link", { name: "Newer" })).toBeVisible();
  });

  it("renders links as secondary buttons with a visible border", async () => {
    render(Pagination, { page: 2, pages: 3 });
    const link = page.getByRole("link", { name: "Older" });
    await expect.element(link).toHaveClass("button", "secondary");
    expect(getComputedStyle(link.element()).borderTopColor).not.toBe("rgba(0, 0, 0, 0)");
  });

  it("carries the filter params on every link", async () => {
    render(Pagination, { page: 2, pages: 3, query: "field=changed&from=2026-03-01" });
    await expect
      .element(page.getByRole("link", { name: "Newer" }))
      .toHaveAttribute("href", "/?field=changed&from=2026-03-01");
    await expect
      .element(page.getByRole("link", { name: "Older" }))
      .toHaveAttribute("href", "/?field=changed&from=2026-03-01&page=3");
  });
});
