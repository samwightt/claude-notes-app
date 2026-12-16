import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { openPanel } from "#lib/capture/open-panel.svelte.js";
import type { SaveResult } from "#lib/http/save-result.js";
import { handlePaste, registry } from "#lib/actions/registry.js";
import AddLink from "./AddLink.svelte";

type Save = (url: string) => Promise<SaveResult>;
const saved = () => vi.fn<Save>().mockResolvedValue({ ok: true, message: "Link saved" });

function setup(save = saved()) {
  const toasts = { success: vi.fn<(m: string) => number>(), error: vi.fn<(m: string) => number>() };
  const onsaved = vi.fn<() => void>();
  render(AddLink, { save, toasts, onsaved });
  return { save, toasts, onsaved };
}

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

describe("AddLink", () => {
  beforeEach(() => window.addEventListener("paste", pasteListener));
  afterEach(() => {
    openPanel.current = null;
    window.removeEventListener("paste", pasteListener);
  });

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

  it("returns focus to the Add link button when the panel closes", async () => {
    setup();
    const button = page.getByRole("button", { name: "Add link" });
    await button.click();
    await expect.element(button).toHaveAttribute("aria-expanded", "true");
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect.element(button).toHaveFocus();
    await expect.element(button).toHaveAttribute("aria-expanded", "false");
  });

  it("refocuses the field when Add link is clicked while the panel is open", async () => {
    setup();
    const button = page.getByRole("button", { name: "Add link" });
    await button.click();
    const input = page.getByRole("textbox", { name: "Link" });
    (document.activeElement as HTMLElement).blur();
    await button.click();
    await expect.element(input).toHaveFocus();
  });

  describe("pasting", () => {
    it("opens the panel prefilled with the pasted URL and saves nothing yet", async () => {
      const { save } = setup();
      const event = paste(" https://example.com/pasted \n");
      expect(event.defaultPrevented).toBe(true);
      const input = page.getByRole("textbox", { name: "Link" });
      await expect.element(input).toHaveValue("https://example.com/pasted");
      await expect.element(input).toHaveFocus();
      expect(save).not.toHaveBeenCalled();
    });

    it("saves with Enter and refreshes the board", async () => {
      const { save, toasts, onsaved } = setup();
      paste("https://example.com/pasted");
      await expect.element(page.getByRole("textbox", { name: "Link" })).toHaveFocus();
      await userEvent.keyboard("{Enter}");
      await vi.waitFor(() => expect(save).toHaveBeenCalledWith("https://example.com/pasted"));
      await vi.waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Link saved"));
      expect(onsaved).toHaveBeenCalled();
    });

    it("lets the user edit the URL before saving and cancel with Escape", async () => {
      const { save } = setup();
      paste("https://example.com/pasted");
      const input = page.getByRole("textbox", { name: "Link" });
      await userEvent.fill(input, "https://example.com/edited");
      await userEvent.keyboard("{Enter}");
      await vi.waitFor(() => expect(save).toHaveBeenCalledWith("https://example.com/edited"));
      paste("https://example.com/other");
      await expect.element(page.getByRole("textbox", { name: "Link" })).toBeVisible();
      registry.dispatch("Escape");
      await expect.element(page.getByRole("textbox", { name: "Link" })).not.toBeInTheDocument();
      expect(save).toHaveBeenCalledTimes(1);
    });

    it("does not replace a URL the user is editing", async () => {
      setup();
      paste("https://example.com/first");
      const input = page.getByRole("textbox", { name: "Link" });
      await userEvent.fill(input, "https://example.com/edited");
      (document.activeElement as HTMLElement).blur();
      expect(paste("https://example.com/second").defaultPrevented).toBe(false);
      await expect.element(input).toHaveValue("https://example.com/edited");
    });

    it("ignores prose, text fields and non-URL pastes", async () => {
      setup();
      expect(paste("read https://example.com later").defaultPrevented).toBe(false);
      const typing = document.createElement("input");
      document.body.append(typing);
      expect(paste("https://example.com", typing).defaultPrevented).toBe(false);
      typing.remove();
      expect(page.getByRole("textbox", { name: "Link" }).elements()).toHaveLength(0);
    });
  });
});
