import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { openPanel } from "#lib/capture/open-panel.svelte.js";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import NoteComposer from "./NoteComposer.svelte";

const mocks = vi.hoisted(() => ({
  invalidateAll: vi.fn<() => Promise<void>>(async () => {}),
  success: vi.fn<(message: string) => void>(),
  error: vi.fn<(message: string) => void>(),
}));
vi.mock("$app/navigation", () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock("#lib/toast/toasts.svelte.js", () => ({
  toasts: { success: mocks.success, error: mocks.error },
}));

const press = (key: string, target?: EventTarget) =>
  handleKeydown(
    registry,
    Object.defineProperty(new KeyboardEvent("keydown", { key, cancelable: true }), "target", {
      value: target ?? document.body,
    }),
  );

describe("NoteComposer", () => {
  afterEach(() => (openPanel.current = null));

  beforeEach(() => {
    mocks.invalidateAll.mockClear();
    mocks.success.mockClear();
    mocks.error.mockClear();
  });

  it("saves the typed text as a note", async () => {
    const fetchMock = vi.fn<() => Promise<Response>>(
      async () => new Response('{"id":"x"}', { status: 201 }),
    );
    vi.stubGlobal("fetch", fetchMock);
    render(NoteComposer);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill("remember the milk");
    await page.getByRole("button", { name: "Save note" }).click();
    expect(fetchMock).toHaveBeenCalledWith(
      "/api/notes",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ body: "remember the milk" }),
      }),
    );
    await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
    expect(mocks.success).toHaveBeenCalledWith("Note saved");
    await expect.element(page.getByRole("button", { name: "New note" })).toBeVisible();
    vi.unstubAllGlobals();
  });

  it("keeps the text and reports an error when saving fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn<() => Promise<Response>>(async () => new Response(null, { status: 500 })),
    );
    render(NoteComposer);
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill("keep me");
    await page.getByRole("button", { name: "Save note" }).click();
    await vi.waitFor(() => expect(mocks.error).toHaveBeenCalledWith("Could not save the note"));
    await expect.element(page.getByRole("textbox", { name: "Note" })).toHaveValue("keep me");
    vi.unstubAllGlobals();
  });

  it("cannot save a blank note", async () => {
    render(NoteComposer);
    await page.getByRole("button", { name: "New note" }).click();
    await expect.element(page.getByRole("button", { name: "Save note" })).toBeDisabled();
  });

  it("opens with n and cancels with Escape from the textbox", async () => {
    render(NoteComposer);
    press("n");
    const box = page.getByRole("textbox", { name: "Note" });
    await expect.element(box).toHaveFocus();
    press("Escape", box.element());
    await expect.element(page.getByRole("button", { name: "New note" })).toHaveFocus();
    await expect.element(page.getByRole("button", { name: "New note" })).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: "Note" })).not.toBeInTheDocument();
  });
});
