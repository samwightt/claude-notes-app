import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import type { SaveResult } from "#lib/http/save-result.js";
import { UploadError } from "./upload-errors.js";
import Uploader from "./Uploader.svelte";
import { createToasts } from "#lib/toast/toasts.svelte.js";

const mocks = vi.hoisted(() => ({
  invalidateAll: vi.fn<() => Promise<void>>(),
  upload: vi.fn<(file: File, onProgress: (fraction: number) => void) => Promise<void>>(),
}));

vi.mock("$app/navigation", () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock("./upload-queue.svelte.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./upload-queue.svelte.js")>()),
  xhrUpload: () => mocks.upload,
}));

function image(name = "a.png") {
  return new File(["x"], name, { type: "image/png" });
}

function transfer(files: File[]) {
  const data = new DataTransfer();
  for (const file of files) data.items.add(file);
  return data;
}

function fire(target: EventTarget, type: string, dataTransfer: DataTransfer) {
  const event =
    type === "paste"
      ? new ClipboardEvent(type, { clipboardData: dataTransfer, bubbles: true, cancelable: true })
      : new DragEvent(type, { dataTransfer, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event;
}

function chooseInto(input: HTMLInputElement, files: File[]) {
  input.files = transfer(files).files;
  input.dispatchEvent(new Event("change", { bubbles: true }));
}

describe("Uploader", () => {
  beforeEach(() => {
    mocks.invalidateAll.mockReset().mockResolvedValue();
    mocks.upload.mockReset().mockResolvedValue();
  });

  afterEach(() => {
    document.body.querySelectorAll("input.typing").forEach((el) => el.remove());
  });

  it("queues chosen files and resets the input", async () => {
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    chooseInto(input, [image("one.png"), image("two.png")]);

    await expect
      .poll(() => mocks.upload.mock.calls.map(([file]) => file.name))
      .toEqual(["one.png", "two.png"]);
    expect(input.value).toBe("");
    await expect.element(page.getByText("2 uploaded")).toBeVisible();
  });

  it("queues files pasted outside a typing target", async () => {
    render(Uploader);
    const event = fire(document.body, "paste", transfer([image("pasted.png")]));

    await expect.poll(() => mocks.upload.mock.calls.length).toBe(1);
    expect(mocks.upload.mock.calls[0]![0].name).toBe("pasted.png");
    expect(event.defaultPrevented).toBe(true);
  });

  it("ignores a paste without files", async () => {
    render(Uploader);
    const event = fire(document.body, "paste", transfer([]));

    expect(event.defaultPrevented).toBe(false);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("ignores a paste while typing in an input", async () => {
    render(Uploader);
    const typing = document.createElement("input");
    typing.className = "typing";
    document.body.append(typing);
    typing.focus();
    const event = fire(typing, "paste", transfer([image()]));

    expect(event.defaultPrevented).toBe(false);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("queues dropped files and hides the overlay", async () => {
    render(Uploader);
    const data = transfer([image("dropped.png")]);
    fire(document.body, "dragenter", data);
    await expect.element(page.getByText("Drop images to upload")).toBeVisible();

    const drop = fire(document.body, "drop", data);
    await expect.poll(() => mocks.upload.mock.calls.length).toBe(1);
    expect(mocks.upload.mock.calls[0]![0].name).toBe("dropped.png");
    expect(drop.defaultPrevented).toBe(true);
    await expect.element(page.getByText("Drop images to upload")).not.toBeInTheDocument();
  });

  it("ignores a drop without files", async () => {
    render(Uploader);
    const data = new DataTransfer();
    data.setData("text/plain", "hello");
    fire(document.body, "dragenter", data);
    const drop = fire(document.body, "drop", data);

    expect(drop.defaultPrevented).toBe(false);
    expect(mocks.upload).not.toHaveBeenCalled();
  });

  it("shows the overlay on drag enter and hides it when the drag leaves", async () => {
    render(Uploader);
    const data = transfer([image()]);
    fire(document.body, "dragenter", data);
    await expect.element(page.getByText("Drop images to upload")).toBeVisible();

    fire(document.body, "dragleave", data);
    await expect.element(page.getByText("Drop images to upload")).not.toBeInTheDocument();
  });

  it("skips the overlay when the page shows its own drop zone", async () => {
    render(Uploader, { overlay: false });
    fire(document.body, "dragenter", transfer([image()]));
    await expect.element(page.getByText("Drop images to upload")).not.toBeInTheDocument();
  });

  it("opens the file picker from the u action", async () => {
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});

    registry.dispatch("u");
    expect(click).toHaveBeenCalledTimes(1);
  });

  it("refreshes the page data once after the queue settles", async () => {
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    chooseInto(input, [image("one.png"), image("two.png")]);

    await expect.poll(() => mocks.invalidateAll.mock.calls.length).toBe(1);
    expect(mocks.upload).toHaveBeenCalledTimes(2);
  });

  it("shows a failed upload in the toast", async () => {
    mocks.upload.mockRejectedValue(new UploadError({ kind: "http", status: 413 }));
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    chooseInto(input, [image("bad.png")]);

    await expect.element(page.getByRole("alert")).toHaveTextContent("The file is too large.");
  });

  it("retries a failed upload from the toast", async () => {
    mocks.upload.mockRejectedValueOnce(new UploadError({ kind: "network" }));
    mocks.upload.mockResolvedValue(undefined);
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    chooseInto(input, [image("flaky.png")]);

    await expect
      .element(page.getByText("Network problem. Check your connection and retry."))
      .toBeVisible();
    await page.getByRole("button", { name: "Retry", exact: true }).first().click();
    await expect.poll(() => mocks.upload.mock.calls.length).toBe(2);
    await expect.element(page.getByRole("alert")).not.toBeInTheDocument();
  });

  describe("notification history", () => {
    function choose(files: File[]) {
      const input = page.getByTestId("upload-input").element() as HTMLInputElement;
      chooseInto(input, files);
    }

    it("records a summary of a successful batch", async () => {
      const toasts = createToasts();
      render(Uploader, { toasts });
      choose([image("one.png"), image("two.png")]);
      await expect.poll(() => toasts.history[0]?.message).toBe("Uploaded 2 images");
      expect(toasts.history[0].kind).toBe("success");
      expect(toasts.items).toEqual([]);
    });

    it("records each failure as an unread error with a Retry that survives dismissing the toast", async () => {
      const toasts = createToasts();
      mocks.upload.mockRejectedValueOnce(new UploadError({ kind: "http", status: 413 }));
      render(Uploader, { toasts });
      choose([image("big.png")]);
      await expect
        .poll(() => toasts.history[0]?.message)
        .toBe("Upload failed: big.png: The file is too large.");
      expect(toasts.history[0].kind).toBe("error");
      expect(toasts.hasUnreadError).toBe(true);
      await page.getByRole("button", { name: "Dismiss all" }).click();
      toasts.runHistoryAction(toasts.history[0].id);
      await expect.poll(() => mocks.upload.mock.calls.length).toBe(2);
      await expect.poll(() => toasts.history[0]?.message).toBe("Uploaded 1 image");
    });

    it("marks a failed upload as showing while the upload toast lists it, and offers Retry after", async () => {
      const toasts = createToasts();
      mocks.upload.mockRejectedValueOnce(new UploadError({ kind: "network" }));
      render(Uploader, { toasts });
      choose([image("flaky.png")]);
      await expect.poll(() => toasts.history.length).toBe(1);
      expect(toasts.history[0].live?.()).toBe(true);
      await page.getByRole("button", { name: "Dismiss all" }).click();
      expect(toasts.history[0].live?.()).toBe(false);
    });

    it("does not re-upload from the history after a queue retry succeeded and was cleared", async () => {
      const toasts = createToasts();
      mocks.upload.mockRejectedValueOnce(new UploadError({ kind: "network" }));
      render(Uploader, { toasts });
      choose([image("flaky.png")]);
      await expect.poll(() => toasts.history.length).toBe(1);
      const entry = toasts.history[0];
      await page.getByRole("button", { name: "Retry", exact: true }).first().click();
      await expect.poll(() => toasts.history[0]?.message).toBe("Uploaded 1 image");
      await page.getByRole("button", { name: "Dismiss all" }).click();
      toasts.runHistoryAction(entry.id);
      toasts.runHistoryAction(entry.id);
      expect(mocks.upload).toHaveBeenCalledTimes(2);
    });

    it("does not upload twice when the toast already retried the file", async () => {
      const toasts = createToasts();
      mocks.upload.mockRejectedValueOnce(new UploadError({ kind: "network" }));
      render(Uploader, { toasts });
      choose([image("flaky.png")]);
      await expect.poll(() => toasts.history.length).toBe(1);
      const entry = toasts.history[0];
      await page.getByRole("button", { name: "Retry", exact: true }).first().click();
      await expect.poll(() => mocks.upload.mock.calls.length).toBe(2);
      await expect.poll(() => toasts.history[0]?.message).toBe("Uploaded 1 image");
      toasts.runHistoryAction(entry.id);
      expect(mocks.upload).toHaveBeenCalledTimes(2);
    });
  });

  describe("with captureText off", () => {
    it("uploads through the given function and ignores text", async () => {
      const upload = vi.fn<(file: File, onProgress: (fraction: number) => void) => Promise<void>>();
      upload.mockResolvedValue();
      const save = vi.fn<(url: string) => Promise<SaveResult>>();
      render(Uploader, { upload, captureText: false, save });

      const data = transfer([]);
      data.setData("text/plain", "https://example.com");
      const paste = fire(document.body, "paste", data);
      expect(paste.defaultPrevented).toBe(false);
      const drop = fire(document.body, "drop", data);
      expect(drop.defaultPrevented).toBe(false);
      expect(save).not.toHaveBeenCalled();

      fire(document.body, "paste", transfer([image("p.png")]));
      await expect.poll(() => upload.mock.calls.length).toBe(1);
      expect(mocks.upload).not.toHaveBeenCalled();
    });

    it("leaves the u action to the page when chooseAction is off", async () => {
      render(Uploader, { captureText: false, chooseAction: false });
      const input = page.getByTestId("upload-input").element() as HTMLInputElement;
      const click = vi.spyOn(input, "click").mockImplementation(() => {});
      registry.dispatch("u");
      expect(click).not.toHaveBeenCalled();
    });
  });

  describe("pasting and dropping a URL", () => {
    const save = vi.fn<(url: string) => Promise<SaveResult>>();
    const saveNote = vi.fn<(body: string) => Promise<SaveResult>>();
    const toasts = {
      success: vi.fn<(message: string) => number>(),
      error: vi.fn<(message: string) => number>(),
      note: vi.fn<(kind: "success" | "error", message: string) => number>(),
    };

    function text(type: string, value: string, files: File[] = []) {
      const data = transfer(files);
      data.setData(type, value);
      return data;
    }

    beforeEach(() => {
      saveNote.mockReset().mockResolvedValue({ ok: true, message: "Note saved" });
      save.mockReset().mockResolvedValue({ ok: true, message: "Link saved" });
      toasts.success.mockReset();
      toasts.error.mockReset();
    });

    it("saves a pasted URL as a link and refreshes the board", async () => {
      render(Uploader, { save, toasts });
      const event = fire(document.body, "paste", text("text/plain", " https://example.com/a \n"));
      expect(event.defaultPrevented).toBe(true);
      await expect.poll(() => save.mock.calls).toEqual([["https://example.com/a"]]);
      await expect.poll(() => toasts.success.mock.calls).toEqual([["Link saved"]]);
      await expect.poll(() => mocks.invalidateAll.mock.calls.length).toBe(1);
      expect(mocks.upload).not.toHaveBeenCalled();
    });

    it("saves prose containing a URL as a note, not a link", async () => {
      render(Uploader, { save, saveNote, toasts });
      const event = fire(
        document.body,
        "paste",
        text("text/plain", "read https://example.com later"),
      );
      expect(event.defaultPrevented).toBe(true);
      await expect.poll(() => saveNote.mock.calls).toEqual([["read https://example.com later"]]);
      expect(save).not.toHaveBeenCalled();
    });

    it("saves pasted text as a note, shows a toast and refreshes the board", async () => {
      render(Uploader, { save, saveNote, toasts });
      fire(document.body, "paste", text("text/plain", "line one\nline two"));
      await expect.poll(() => saveNote.mock.calls).toEqual([["line one\nline two"]]);
      await expect.poll(() => toasts.success.mock.calls).toEqual([["Note saved"]]);
      await expect.poll(() => mocks.invalidateAll.mock.calls.length).toBe(1);
    });

    it("ignores a blank paste and a paste into a text field", async () => {
      render(Uploader, { save, saveNote, toasts });
      expect(fire(document.body, "paste", text("text/plain", "  \n ")).defaultPrevented).toBe(
        false,
      );
      const typing = document.createElement("input");
      typing.className = "typing";
      document.body.append(typing);
      expect(fire(typing, "paste", text("text/plain", "typed")).defaultPrevented).toBe(false);
      expect(saveNote).not.toHaveBeenCalled();
    });

    it("keeps pasted files as images even when text is present", async () => {
      render(Uploader, { save, saveNote, toasts });
      fire(document.body, "paste", text("text/plain", "caption", [image("with-text.png")]));
      await expect.poll(() => mocks.upload.mock.calls.length).toBe(1);
      expect(saveNote).not.toHaveBeenCalled();
    });

    it("shows the error when the note cannot be saved", async () => {
      saveNote.mockResolvedValue({ ok: false, error: "Could not save the note" });
      render(Uploader, { save, saveNote, toasts });
      fire(document.body, "paste", text("text/plain", "oops"));
      await expect.poll(() => toasts.error.mock.calls).toEqual([["Could not save the note"]]);
      expect(mocks.invalidateAll).not.toHaveBeenCalled();
    });

    it("keeps image behavior when a URL arrives with a file", async () => {
      render(Uploader, { save, toasts });
      fire(document.body, "paste", text("text/plain", "https://example.com", [image("both.png")]));
      await expect.poll(() => mocks.upload.mock.calls.length).toBe(1);
      expect(save).not.toHaveBeenCalled();
    });

    it("does not save a URL pasted into an input", async () => {
      render(Uploader, { save, toasts });
      const typing = document.createElement("input");
      typing.className = "typing";
      document.body.append(typing);
      const event = fire(typing, "paste", text("text/plain", "https://example.com"));
      expect(event.defaultPrevented).toBe(false);
      expect(save).not.toHaveBeenCalled();
    });

    it("shows an error toast and skips the refresh when saving fails", async () => {
      save.mockResolvedValue({ ok: false, error: "Could not save the link" });
      render(Uploader, { save, toasts });
      fire(document.body, "paste", text("text/plain", "https://example.com"));
      await expect.poll(() => toasts.error.mock.calls).toEqual([["Could not save the link"]]);
      expect(mocks.invalidateAll).not.toHaveBeenCalled();
    });

    it("saves a dropped text/uri-list", async () => {
      render(Uploader, { save, toasts });
      const over = fire(document.body, "dragover", text("text/uri-list", "https://example.com/d"));
      expect(over.defaultPrevented).toBe(true);
      const drop = fire(document.body, "drop", text("text/uri-list", "https://example.com/d"));
      expect(drop.defaultPrevented).toBe(true);
      await expect.poll(() => save.mock.calls).toEqual([["https://example.com/d"]]);
    });

    it("ignores a drag that started inside the page", async () => {
      render(Uploader, { save, toasts });
      fire(document.body, "dragstart", text("text/uri-list", "https://example.com/own"));
      const drop = fire(document.body, "drop", text("text/uri-list", "https://example.com/own"));
      expect(drop.defaultPrevented).toBe(false);
      expect(save).not.toHaveBeenCalled();
      fire(document.body, "drop", text("text/uri-list", "https://example.com/next"));
      await expect.poll(() => save.mock.calls).toEqual([["https://example.com/next"]]);
    });

    it("leaves a URL dropped on a text field to the browser", async () => {
      render(Uploader, { save, toasts });
      const typing = document.createElement("input");
      typing.className = "typing";
      document.body.append(typing);
      const data = text("text/uri-list", "https://example.com/field");
      expect(fire(typing, "dragover", data).defaultPrevented).toBe(false);
      expect(fire(typing, "drop", data).defaultPrevented).toBe(false);
      expect(save).not.toHaveBeenCalled();
    });

    it("does not explain a bad link list dropped on a text field or dragged from the page", async () => {
      render(Uploader, { save, saveNote, toasts });
      const typing = document.createElement("input");
      typing.className = "typing";
      document.body.append(typing);
      const bad = text("text/uri-list", "https://a.example\r\nhttps://b.example");
      fire(typing, "drop", bad);
      fire(document.body, "dragstart", bad);
      fire(document.body, "drop", bad);
      expect(toasts.error).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });

    it("uploads dropped files instead of saving a link carried with them", async () => {
      render(Uploader, { save, saveNote, toasts });
      fire(
        document.body,
        "drop",
        text("text/uri-list", "https://example.com/both", [image("both.png")]),
      );
      await expect.poll(() => mocks.upload.mock.calls.length).toBe(1);
      expect(save).not.toHaveBeenCalled();
    });

    it("explains a dropped link list it cannot save instead of navigating", async () => {
      render(Uploader, { save, toasts });
      const drop = fire(
        document.body,
        "drop",
        text("text/uri-list", "https://a.example\r\nhttps://b.example"),
      );
      expect(drop.defaultPrevented).toBe(true);
      expect(toasts.error).toHaveBeenCalledWith("Drop a single http or https link");
      fire(document.body, "drop", text("text/uri-list", "ftp://a.example"));
      expect(toasts.error).toHaveBeenCalledTimes(2);
      expect(save).not.toHaveBeenCalled();
    });

    it("survives a failed board refresh", async () => {
      mocks.invalidateAll.mockRejectedValue(new Error("offline"));
      render(Uploader, { save, toasts });
      fire(document.body, "paste", text("text/plain", "https://example.com"));
      await expect.poll(() => toasts.success.mock.calls.length).toBe(1);
    });
  });
});
