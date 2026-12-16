import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import TagFilter from "./TagFilter.svelte";

const tags = [
  { id: "1", name: "cats", count: 3 },
  { id: "2", name: "Memes", count: 0 },
];
const withMemes = [tags[0], { ...tags[1], count: 2 }];

describe("tag filter", () => {
  it("lists the tags with counts as links to the filtered board", async () => {
    render(TagFilter, { tags, active: null });
    await expect
      .element(page.getByRole("link", { name: "cats 3" }))
      .toHaveAttribute("href", "/?tag=cats");
    await expect.element(page.getByRole("link", { name: "Clear filter" })).not.toBeInTheDocument();
  });

  it("leaves out tags with no items", async () => {
    render(TagFilter, { tags, active: null });
    await expect.element(page.getByRole("link", { name: "Memes 0" })).not.toBeInTheDocument();
  });

  it("keeps a tag with no items when it is the active filter", async () => {
    render(TagFilter, { tags, active: "memes" });
    await expect.element(page.getByRole("link", { name: "Memes 0" })).toBeVisible();
  });

  it("draws only the active tag in the accent colour", async () => {
    render(TagFilter, {
      tags: [
        { id: "1", name: "cats", count: 3 },
        { id: "2", name: "dogs", count: 1 },
      ],
      active: "cats",
    });
    const color = (name: string) =>
      getComputedStyle(page.getByRole("link", { name }).element()).color;
    expect(color("cats 3")).not.toBe(color("dogs 1"));
    expect(color("dogs 1")).toBe(getComputedStyle(document.body).color);
  });

  it("marks the active tag and offers a way to clear it, keeping other filters", async () => {
    render(TagFilter, { tags: withMemes, active: "CATS", query: "sort=oldest&tag=cats" });
    await expect
      .element(page.getByRole("link", { name: "cats 3" }))
      .toHaveAttribute("aria-current", "true");
    await expect
      .element(page.getByRole("link", { name: "Clear filter" }))
      .toHaveAttribute("href", "/?sort=oldest");
    await expect
      .element(page.getByRole("link", { name: "Memes 2" }))
      .toHaveAttribute("href", "/?sort=oldest&tag=Memes");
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
