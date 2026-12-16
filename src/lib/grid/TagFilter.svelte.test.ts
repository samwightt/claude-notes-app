import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import TagFilter from "./TagFilter.svelte";

const tags = [
  { id: "1", name: "cats", count: 3 },
  { id: "2", name: "Memes", count: 0 },
];

describe("tag filter", () => {
  it("lists the tags with counts as links to the filtered board", async () => {
    render(TagFilter, { tags, active: null });
    await expect
      .element(page.getByRole("link", { name: "cats 3" }))
      .toHaveAttribute("href", "/?tag=cats");
    await expect.element(page.getByRole("link", { name: "Memes 0" })).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Clear filter" })).not.toBeInTheDocument();
  });

  it("marks the active tag and offers a way to clear it, keeping other filters", async () => {
    render(TagFilter, { tags, active: "CATS", query: "sort=oldest&tag=cats" });
    await expect
      .element(page.getByRole("link", { name: "cats 3" }))
      .toHaveAttribute("aria-current", "true");
    await expect
      .element(page.getByRole("link", { name: "Clear filter" }))
      .toHaveAttribute("href", "/?sort=oldest");
    await expect
      .element(page.getByRole("link", { name: "Memes 0" }))
      .toHaveAttribute("href", "/?sort=oldest&tag=Memes");
  });

  it("links the active tag to its management page", async () => {
    render(TagFilter, { tags, active: "memes" });
    await expect
      .element(page.getByRole("link", { name: "Edit tag" }))
      .toHaveAttribute("href", "/tags/Memes");
  });

  it("does not link to a management page for a tag that no longer exists", async () => {
    render(TagFilter, { tags, active: "gone" });
    await expect.element(page.getByRole("link", { name: "Edit tag" })).not.toBeInTheDocument();
  });

  it("still offers to clear a filter for a tag that no longer exists", async () => {
    render(TagFilter, { tags: [], active: "gone" });
    await expect.element(page.getByRole("link", { name: "Clear filter" })).toBeVisible();
  });

  it("renders nothing without tags or a filter", async () => {
    render(TagFilter, { tags: [], active: null });
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
  });

  it("renders compact chips that share a row and truncate long names", async () => {
    const long = "a-very-long-tag-name-".repeat(8);
    render(TagFilter, {
      tags: [
        { id: "1", name: "cats", count: 1 },
        { id: "2", name: "dogs", count: 1 },
        { id: "3", name: long, count: 1 },
      ],
      active: null,
    });
    const cats = page.getByRole("link", { name: "cats 1" }).element() as HTMLElement;
    const dogs = page.getByRole("link", { name: "dogs 1" }).element() as HTMLElement;
    const wide = page.getByRole("link", { name: `${long} 1` }).element() as HTMLElement;
    expect(cats.getBoundingClientRect().height).toBeLessThanOrEqual(32);
    expect(dogs.getBoundingClientRect().top).toBe(cats.getBoundingClientRect().top);
    expect(wide.getBoundingClientRect().right).toBeLessThanOrEqual(window.innerWidth);
    expect(wide).toHaveAttribute("title", long);
  });
});
