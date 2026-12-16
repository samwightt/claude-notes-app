import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import Filmstrip from "./Filmstrip.svelte";
import "../../app.css";

const ids = ["a", "b", "c", "d"];

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

describe("filmstrip", () => {
  it("links each neighbour and marks the current image", async () => {
    render(Filmstrip, { ids, currentId: "c" });
    const links = page.getByRole("link");
    await expect.element(links.nth(0)).toHaveAttribute("href", "/items/a");
    await expect
      .element(page.getByRole("link", { name: "Image 3 (current)" }))
      .toHaveAttribute("aria-current", "true");
    await expect
      .element(page.getByRole("link", { name: "Open image 2" }))
      .not.toHaveAttribute("aria-current");
  });

  it("builds each link with the given href function", async () => {
    render(Filmstrip, {
      ids,
      currentId: "a",
      hrefFor: (id, index) => `/items/g?n=${index + 1}&i=${id}`,
    });
    await expect.element(page.getByRole("link").nth(2)).toHaveAttribute("href", "/items/g?n=3&i=c");
  });

  it("is hidden when there are no neighbours", async () => {
    render(Filmstrip, { ids: ["a"], currentId: "a" });
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
  });

  it("is a single tab stop on the current image", async () => {
    render(Filmstrip, { ids, currentId: "c" });
    await expect
      .element(page.getByRole("link", { name: "Image 3 (current)" }))
      .toHaveAttribute("tabindex", "0");
    await expect
      .element(page.getByRole("link", { name: "Open image 1" }))
      .toHaveAttribute("tabindex", "-1");
  });

  it("moves focus with arrow and vim keys once the strip has focus", async () => {
    render(Filmstrip, { ids, currentId: "b" });
    press("ArrowRight");
    expect(document.activeElement).not.toBe(document.querySelector('[data-id="c"]'));

    (document.querySelector('[data-id="b"]') as HTMLElement).focus();
    press("ArrowRight");
    expect(document.activeElement).toBe(document.querySelector('[data-id="c"]'));
    press("l");
    expect(document.activeElement).toBe(document.querySelector('[data-id="d"]'));
    press("ArrowRight");
    expect(document.activeElement).toBe(document.querySelector('[data-id="d"]'));
    press("h");
    press("ArrowLeft");
    press("ArrowLeft");
    press("ArrowLeft");
    expect(document.activeElement).toBe(document.querySelector('[data-id="a"]'));
  });

  it("resets the tab stop to the current image when it changes", async () => {
    const screen = await render(Filmstrip, { ids, currentId: "b" });
    (document.querySelector('[data-id="d"]') as HTMLElement).focus();
    await screen.rerender({ ids, currentId: "a" });
    await expect
      .element(page.getByRole("link", { name: "Image 1 (current)" }))
      .toHaveAttribute("tabindex", "0");
  });

  it("lists its actions in the registry for help", async () => {
    render(Filmstrip, { ids, currentId: "b" });
    (document.querySelector('[data-id="b"]') as HTMLElement).focus();
    const labels = registry.list().map((action) => action.label);
    expect(labels).toContain("Previous in filmstrip");
    expect(labels).toContain("Next in filmstrip");
  });
});
