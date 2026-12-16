import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import { UploadError } from "./upload-errors.js";
import Uploader from "./Uploader.svelte";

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

  it("opens the file picker from the button", async () => {
    render(Uploader);
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});

    await page.getByRole("button", { name: "Upload images" }).click();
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

  describe("drop hint", () => {
    const hint = "or paste, or drop files anywhere on the page";

    it("is rendered on the first paint and hidden for coarse pointers by CSS", async () => {
      render(Uploader);
      const element = document.querySelector(".hint")!;
      expect(element.textContent).toBe(hint);
      const rules = [...document.styleSheets]
        .flatMap((sheet) => [...sheet.cssRules])
        .filter((rule): rule is CSSMediaRule => rule instanceof CSSMediaRule)
        .filter((rule) => rule.conditionText.includes("pointer: coarse"))
        .flatMap((rule) => [...rule.cssRules].map((inner) => inner.cssText));
      expect(rules.some((text) => text.includes(".hint") && text.includes("display: none"))).toBe(
        true,
      );
    });

    it("is shown on fine pointers", async () => {
      render(Uploader);
      await expect.element(page.getByText(hint)).toBeVisible();
    });
  });
});
