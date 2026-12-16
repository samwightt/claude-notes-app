import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import Filmstrip from "./Filmstrip.svelte";
import "../../app.css";

const mocks = vi.hoisted(() => ({ goto: vi.fn<(href: string) => Promise<void>>() }));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));

const ids = ["a", "b", "c", "d"];

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

describe("filmstrip", () => {
  beforeEach(() => mocks.goto.mockReset());

  it("links each neighbour and marks the current image", async () => {
    render(Filmstrip, { ids, currentId: "c" });
    const links = page.getByRole("link");
    await expect.element(links.nth(0)).toHaveAttribute("href", "/items/a");
    await expect
      .element(page.getByRole("link", { name: "Image 3 of 4" }))
      .toHaveAttribute("aria-current", "true");
    await expect
      .element(page.getByRole("link", { name: "Image 2 of 4" }))
      .not.toHaveAttribute("aria-current");
  });

  it("is hidden when there are no neighbours", async () => {
    render(Filmstrip, { ids: ["a"], currentId: "a" });
    await expect.element(page.getByRole("navigation")).not.toBeInTheDocument();
  });

  it("is a single tab stop on the current image", async () => {
    render(Filmstrip, { ids, currentId: "c" });
    await expect
      .element(page.getByRole("link", { name: "Image 3 of 4" }))
      .toHaveAttribute("tabindex", "0");
    await expect
      .element(page.getByRole("link", { name: "Image 1 of 4" }))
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

  it("lists its actions in the registry for help", async () => {
    render(Filmstrip, { ids, currentId: "b" });
    (document.querySelector('[data-id="b"]') as HTMLElement).focus();
    const labels = registry.list().map((action) => action.label);
    expect(labels).toContain("Previous in filmstrip");
    expect(labels).toContain("Next in filmstrip");
  });
});
