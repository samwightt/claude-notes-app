import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import { toasts } from "#lib/toast/toasts.svelte.js";
import "../../app.css";
import ImageText from "./ImageText.svelte";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));

type Save = (id: string, text: { title: string; description: string }) => Promise<boolean>;
const props = (overrides: Record<string, unknown> = {}) => ({
  id: "i1",
  title: "Sunset",
  description: "Over the bay",
  save: vi.fn<Save>().mockResolvedValue(true),
  ...overrides,
});

describe("ImageText", () => {
  it("shows the title and description, or prompts to add them", async () => {
    render(ImageText, props());
    await expect.element(page.getByText("Sunset")).toBeVisible();
    await expect.element(page.getByText("Over the bay")).toBeVisible();
  });

  it("prompts to add text when empty", async () => {
    render(ImageText, props({ title: null, description: null }));
    await expect.element(page.getByText("Add a title")).toBeVisible();
    await expect.element(page.getByText("Add a description")).toBeVisible();
  });

  it("keeps the block left-aligned with a dashed outline at rest", async () => {
    render(ImageText, props({ title: null, description: null }));
    const reader = page.getByTitle("Edit title and description").element();
    expect(getComputedStyle(reader).justifyContent).toBe("start");
    expect(reader.querySelector(".value")!.getBoundingClientRect().left).toBeLessThan(
      reader.getBoundingClientRect().left + 20,
    );
    expect(getComputedStyle(reader).borderStyle).toBe("dashed");
  });

  it("edits on click and saves both fields", async () => {
    const p = props();
    render(ImageText, p);
    await page.getByTitle("Edit title and description").click();
    const title = page.getByLabelText("Title");
    await expect.element(title).toHaveFocus();
    await userEvent.fill(title, "Dusk");
    await userEvent.fill(page.getByLabelText("Description"), "");
    await page.getByRole("button", { name: "Save" }).click();
    expect(p.save).toHaveBeenCalledWith("i1", { title: "Dusk", description: "" });
    await expect.element(page.getByLabelText("Title")).not.toBeInTheDocument();
  });

  it("starts editing with the e shortcut and cancels with Escape without saving", async () => {
    const p = props();
    render(ImageText, p);
    await expect.poll(() => registry.list().some((a) => a.id === "detail.edit-text")).toBe(true);
    expect(registry.list().find((a) => a.id === "detail.edit-text")?.label).toBe(
      "Edit title and description",
    );
    expect(registry.dispatch("e")).toBe(true);
    await expect.element(page.getByLabelText("Title")).toBeVisible();
    await userEvent.fill(page.getByLabelText("Title"), "Changed");
    expect(registry.dispatch("Escape", false, true)).toBe(true);
    await expect.element(page.getByLabelText("Title")).not.toBeInTheDocument();
    expect(p.save).not.toHaveBeenCalled();
  });

  it("does not save when nothing changed", async () => {
    const p = props();
    render(ImageText, p);
    await page.getByTitle("Edit title and description").click();
    await page.getByRole("button", { name: "Save" }).click();
    expect(p.save).not.toHaveBeenCalled();
    await expect.element(page.getByLabelText("Title")).not.toBeInTheDocument();
  });

  it("keeps the edit open and says so when saving fails", async () => {
    const p = props({ save: vi.fn<Save>().mockResolvedValue(false) });
    render(ImageText, p);
    await page.getByTitle("Edit title and description").click();
    await userEvent.fill(page.getByLabelText("Title"), "Dusk");
    await page.getByRole("button", { name: "Save" }).click();
    await expect.element(page.getByLabelText("Title")).toHaveValue("Dusk");
    expect(toasts.items.map((t) => t.message)).toContain(
      "Could not save your changes. They are still here, so try again.",
    );
  });
});
