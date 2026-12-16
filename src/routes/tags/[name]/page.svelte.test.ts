import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { cleanup, render } from "vitest-browser-svelte";
import { superValidate } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { addAliasSchema } from "#lib/tags/alias-schemas.js";
import { registry } from "#lib/actions/registry.js";
import Page from "./+page.svelte";

vi.mock("$app/forms", () => ({
  enhance: () => ({ destroy: () => {} }),
  applyAction: vi.fn<() => void>(),
}));
vi.mock("$app/navigation", () => ({
  goto: vi.fn<() => void>(),
  invalidateAll: vi.fn<() => void>(),
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
}));

async function data(aliases: { id: string; alias: string }[]) {
  return {
    tag: { id: "t1", name: "humor", description: null },
    aliases,
    addAliasForm: await superValidate(valibot(addAliasSchema)),
  };
}

describe("tag page", () => {
  afterEach(() => cleanup());

  it("lists aliases with a remove button each", async () => {
    render(Page, { data: await data([{ id: "a1", alias: "lol" }]) } as never);
    await expect.element(page.getByRole("heading", { name: "humor" })).toBeVisible();
    await expect.element(page.getByText("lol")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Remove alias lol" })).toBeVisible();
  });

  it("shows an empty state and the add field when there are no aliases", async () => {
    render(Page, { data: await data([]) } as never);
    await expect.element(page.getByText("No aliases yet.")).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: "Add an alias" })).toBeVisible();
  });

  it("does not remove an alias when Delete is pressed while typing", async () => {
    render(Page, { data: await data([{ id: "a1", alias: "lol" }]) } as never);
    const remove = page.getByRole("button", { name: "Remove alias lol" }).element() as HTMLElement;
    const onclick = vi.fn<(e: Event) => void>((e) => e.preventDefault());
    remove.addEventListener("click", onclick);
    remove.focus();
    registry.dispatch("Delete", false, true);
    expect(onclick).not.toHaveBeenCalled();
  });

  it("links to the images with the tag", async () => {
    render(Page, { data: await data([]) } as never);
    await expect
      .element(page.getByRole("link", { name: /Show images tagged humor/ }))
      .toHaveAttribute("href", "/?tag=humor");
  });

  it("registers add and remove actions that focus the field and press the focused remove button", async () => {
    render(Page, { data: await data([{ id: "a1", alias: "lol" }]) } as never);
    await expect.element(page.getByRole("textbox", { name: "Add an alias" })).toBeVisible();
    registry.dispatch("a");
    expect(document.activeElement).toBe(
      page.getByRole("textbox", { name: "Add an alias" }).element(),
    );
    const remove = page.getByRole("button", { name: "Remove alias lol" }).element() as HTMLElement;
    const onclick = vi.fn<(e: Event) => void>((e) => e.preventDefault());
    remove.addEventListener("click", onclick);
    remove.focus();
    registry.dispatch("Delete");
    expect(onclick).toHaveBeenCalledOnce();
  });
});
