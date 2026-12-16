import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import AddLink from "./AddLink.svelte";
import type { SaveLinkResult } from "./client.js";

type Save = (url: string) => Promise<SaveLinkResult>;
const saved = () => vi.fn<Save>().mockResolvedValue({ ok: true, message: "Link saved" });

function setup(save = saved()) {
  const toasts = { success: vi.fn<(m: string) => number>(), error: vi.fn<(m: string) => number>() };
  const onsaved = vi.fn<() => void>();
  render(AddLink, { save, toasts, onsaved });
  return { save, toasts, onsaved };
}

describe("AddLink", () => {
  it("registers a labelled Add a link action", async () => {
    setup();
    expect(registry.list().some((a) => a.id === "link.add" && a.label === "Add a link")).toBe(true);
    expect(registry.collisions()).toEqual([]);
  });

  it("opens from the shortcut with the field focused and submits with Enter", async () => {
    const { save, toasts, onsaved } = setup();
    registry.dispatch("a");
    const input = page.getByRole("textbox", { name: "Link" });
    await expect.element(input).toHaveFocus();
    await expect.element(input).toHaveAttribute("inputmode", "url");
    await userEvent.fill(input, "example.com/post");
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(save).toHaveBeenCalledWith("https://example.com/post"));
    await vi.waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Link saved"));
    expect(onsaved).toHaveBeenCalled();
    await expect.element(page.getByRole("button", { name: "Add link" })).toBeVisible();
  });

  it("shows a validation message and does not save an invalid URL", async () => {
    const { save } = setup();
    await page.getByRole("button", { name: "Add link" }).click();
    await userEvent.fill(page.getByRole("textbox", { name: "Link" }), "ftp://example.com");
    await page.getByRole("button", { name: "Save link" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Enter an http or https URL");
    expect(save).not.toHaveBeenCalled();
  });

  it("shows the server error and keeps the form open", async () => {
    const { toasts } = setup(vi.fn<Save>().mockResolvedValue({ ok: false, error: "Nope" }));
    await page.getByRole("button", { name: "Add link" }).click();
    await userEvent.fill(page.getByRole("textbox", { name: "Link" }), "example.com");
    await page.getByRole("button", { name: "Save link" }).click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Nope");
    expect(toasts.error).toHaveBeenCalledWith("Nope");
  });

  it("closes on Escape", async () => {
    setup();
    await page.getByRole("button", { name: "Add link" }).click();
    registry.dispatch("Escape");
    await expect.element(page.getByRole("textbox", { name: "Link" })).not.toBeInTheDocument();
  });
});
