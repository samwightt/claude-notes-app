import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { openPanel } from "#lib/capture/open-panel.svelte.js";
import { handleKeydown, handlePaste, registry } from "#lib/actions/registry.js";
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

const pasteListener = (event: ClipboardEvent) => handlePaste(registry, event);

function paste(text: string, target: EventTarget = document.body) {
  const data = new DataTransfer();
  data.setData("text/plain", text);
  const event = new ClipboardEvent("paste", {
    clipboardData: data,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

describe("NoteComposer", () => {
  afterEach(() => {
    openPanel.current = null;
    window.removeEventListener("paste", pasteListener);
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    window.addEventListener("paste", pasteListener);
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

  describe("pasting", () => {
    it("opens the panel prefilled with the pasted text and creates nothing yet", async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      const event = paste("pasted idea\nsecond line");
      expect(event.defaultPrevented).toBe(true);
      const box = page.getByRole("textbox", { name: "Note" });
      await expect.element(box).toHaveValue("pasted idea\nsecond line");
      await expect.element(box).toHaveFocus();
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("saves with Enter right after a paste", async () => {
      const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      paste("pasted idea");
      await expect.element(page.getByRole("textbox", { name: "Note" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
      expect(fetchMock.mock.calls[0]![1]).toMatchObject({
        body: JSON.stringify({ body: "pasted idea" }),
      });
    });

    it("treats Enter as a newline once the pasted text is edited, and Shift+Enter as a newline", async () => {
      const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      paste("pasted idea");
      const box = page.getByRole("textbox", { name: "Note" });
      await expect.element(box).toHaveFocus();
      await userEvent.keyboard("{Shift>}{Enter}{/Shift}more{Enter}end");
      await expect.element(box).toHaveValue("pasted idea\nmore\nend");
      expect(fetchMock).not.toHaveBeenCalled();
      await userEvent.keyboard("{Meta>}{Enter}{/Meta}");
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    });

    it("does not submit on the Enter that ends an IME composition", async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      paste("かな");
      const box = page.getByRole("textbox", { name: "Note" });
      await expect.element(box).toHaveFocus();
      const event = new KeyboardEvent("keydown", {
        key: "Enter",
        keyCode: 229,
        bubbles: true,
        cancelable: true,
      });
      box.element().dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it("does not replace an open panel that holds unsaved text", async () => {
      render(NoteComposer);
      press("n");
      const box = page.getByRole("textbox", { name: "Note" });
      await userEvent.fill(box, "my draft");
      (document.activeElement as HTMLElement).blur();
      expect(paste("stray paste").defaultPrevented).toBe(false);
      await expect.element(box).toHaveValue("my draft");
    });

    it("replaces an empty open panel and starts fresh after a cancelled paste", async () => {
      render(NoteComposer);
      press("n");
      paste("into the empty panel");
      await expect
        .element(page.getByRole("textbox", { name: "Note" }))
        .toHaveValue("into the empty panel");
    });

    it("cancels a pasted note with Escape without saving", async () => {
      const fetchMock = vi.fn<typeof fetch>();
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      paste("discard me");
      const box = page.getByRole("textbox", { name: "Note" });
      await expect.element(box).toBeVisible();
      press("Escape", box.element());
      await expect.element(box).not.toBeInTheDocument();
      expect(fetchMock).not.toHaveBeenCalled();
      press("n");
      await expect.element(page.getByRole("textbox", { name: "Note" })).toHaveValue("");
    });

    it("keeps Enter as a newline in a note opened by hand and saves on Ctrl+Enter", async () => {
      const fetchMock = vi.fn<typeof fetch>(async () => new Response("{}", { status: 201 }));
      vi.stubGlobal("fetch", fetchMock);
      render(NoteComposer);
      press("n");
      const box = page.getByRole("textbox", { name: "Note" });
      await expect.element(box).toHaveFocus();
      await userEvent.keyboard("one{Enter}two");
      await expect.element(box).toHaveValue("one\ntwo");
      expect(fetchMock).not.toHaveBeenCalled();
      await userEvent.keyboard("{Control>}{Enter}{/Control}");
      await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledOnce());
    });

    it("ignores a paste into a text field and a pasted URL", async () => {
      render(NoteComposer);
      const typing = document.createElement("input");
      document.body.append(typing);
      expect(paste("typed", typing).defaultPrevented).toBe(false);
      typing.remove();
      expect(paste("https://example.com/x").defaultPrevented).toBe(false);
      expect(page.getByRole("textbox", { name: "Note" }).elements()).toHaveLength(0);
    });
  });
});
