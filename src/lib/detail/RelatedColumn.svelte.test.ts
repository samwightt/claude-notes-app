import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import RelatedColumn from "./RelatedColumn.svelte";
import "../../app.css";

const items = [
  { id: "a", kind: "image" as const, name: "cat.png" },
  { id: "b", kind: "note" as const, name: "Shopping list" },
  { id: "c", kind: "link" as const, name: "example.com" },
];

function press(key: string) {
  handleKeydown(
    registry,
    new KeyboardEvent("keydown", { key, shiftKey: key === "R", cancelable: true }),
  );
}

describe("related column", () => {
  beforeEach(async () => {
    await page.viewport(1000, 800);
  });

  it("lists each related item with its kind and a link to its detail view", async () => {
    render(RelatedColumn, { items });
    await expect
      .element(page.getByRole("link", { name: /Shopping list/ }))
      .toHaveAttribute("href", "/items/b");
    await expect.element(page.getByText("Image", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Note", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Link", { exact: true })).toBeVisible();
  });

  it("shows an empty state when nothing is related", async () => {
    render(RelatedColumn, { items: [] });
    await expect.element(page.getByText("Nothing related yet")).toBeVisible();
  });

  it("focuses the list and moves between items with arrow and vim keys", async () => {
    render(RelatedColumn, { items });
    press("R");
    const links = page.getByRole("link");
    await expect.element(links.nth(0)).toHaveFocus();
    press("ArrowDown");
    await expect.element(links.nth(1)).toHaveFocus();
    press("j");
    await expect.element(links.nth(2)).toHaveFocus();
    press("j");
    await expect.element(links.nth(2)).toHaveFocus();
    press("k");
    await expect.element(links.nth(1)).toHaveFocus();
    press("ArrowUp");
    await expect.element(links.nth(0)).toHaveFocus();
  });

  it("ignores the navigation keys while focus is elsewhere", async () => {
    render(RelatedColumn, { items });
    press("j");
    await expect.element(page.getByRole("link").nth(0)).not.toHaveFocus();
  });

  it("collapses to a Related (n) header on narrow screens that expands on tap", async () => {
    await page.viewport(400, 800);
    render(RelatedColumn, { items });
    const toggle = page.getByRole("button", { name: "Related (3)" });
    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await expect.element(page.getByText("Shopping list")).not.toBeVisible();
    await toggle.click();
    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    await expect.element(page.getByText("Shopping list")).toBeVisible();
  });

  it("opens the collapsed list when focusing it by keyboard", async () => {
    await page.viewport(400, 800);
    render(RelatedColumn, { items });
    press("R");
    await expect.element(page.getByRole("link").nth(0)).toHaveFocus();
  });

  it("has no focus action when empty", async () => {
    render(RelatedColumn, { items: [] });
    expect(registry.find("related.focus")?.enabled?.()).toBe(false);
  });
});
