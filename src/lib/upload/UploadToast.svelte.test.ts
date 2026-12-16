// @vitest-environment jsdom
import { flushSync, mount, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import UploadToast from "./UploadToast.svelte";
import type { UploadEntry } from "./upload-queue.svelte.js";
import { handleKeydown, registry } from "#lib/actions/registry.js";

function entry(id: number, status: UploadEntry["status"], extra: Partial<UploadEntry> = {}) {
  return { id, name: `f${id}.png`, status, progress: 0, error: null, ...extra } as UploadEntry;
}

describe("UploadToast", () => {
  let component: ReturnType<typeof mount> | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    if (component) unmount(component);
    component = undefined;
    document.body.innerHTML = "";
    vi.useRealTimers();
  });

  function render(entries: UploadEntry[], hooks = {}) {
    const dismiss = vi.fn<(id: number) => void>();
    const clearFinished = vi.fn<() => void>();
    component = mount(UploadToast, {
      target: document.body,
      props: { entries, dismiss, clearFinished, hideAfter: 1000, ...hooks },
    });
    flushSync();
    return { dismiss, clearFinished };
  }

  it("renders nothing without uploads", () => {
    render([]);
    expect(document.querySelector("section")).toBeNull();
  });

  it("shows per-file progress, waiting state and the summary", () => {
    render([entry(1, "uploading", { progress: 0.5 }), entry(2, "queued"), entry(3, "done")]);
    expect(document.body.textContent).toContain("Uploading 2 of 3");
    expect(document.querySelector("progress")?.value).toBe(0.5);
    expect(document.body.textContent).toContain("Waiting");
    expect(document.body.textContent).toContain("Uploaded");
  });

  it("shows errors and dismisses one file", () => {
    const { dismiss } = render([entry(1, "error", { error: "Too big." })]);
    expect(document.querySelector('[role="alert"]')?.textContent).toBe("Too big.");
    expect(document.body.textContent).toContain("1 failed");
    document.querySelector<HTMLButtonElement>("li button")!.click();
    expect(dismiss).toHaveBeenCalledWith(1);
  });

  it("hides itself after a successful run", () => {
    const { clearFinished } = render([entry(1, "done")]);
    vi.advanceTimersByTime(999);
    expect(clearFinished).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(clearFinished).toHaveBeenCalledTimes(1);
  });

  it("stays when something failed", () => {
    const { clearFinished } = render([entry(1, "done"), entry(2, "error", { error: "x" })]);
    vi.advanceTimersByTime(5000);
    expect(clearFinished).not.toHaveBeenCalled();
  });

  it("does not auto-hide while uploads are active", () => {
    const { clearFinished } = render([entry(1, "done"), entry(2, "uploading")]);
    vi.advanceTimersByTime(5000);
    expect(clearFinished).not.toHaveBeenCalled();
  });

  it("cancels the auto-hide when a new upload arrives", () => {
    const entries = $state([entry(1, "done")]);
    const { clearFinished } = render(entries);
    vi.advanceTimersByTime(500);
    entries.push(entry(2, "uploading"));
    flushSync();
    vi.advanceTimersByTime(5000);
    expect(clearFinished).not.toHaveBeenCalled();
  });

  it("dismisses all finished uploads from the header", () => {
    const { clearFinished } = render([entry(1, "error", { error: "x" })]);
    const button = document.querySelector<HTMLButtonElement>("header button")!;
    expect(button.textContent).toBe("Dismiss all");
    button.click();
    expect(clearFinished).toHaveBeenCalledTimes(1);
  });

  it("registers an Escape action that dismisses finished uploads", () => {
    const { clearFinished } = render([entry(1, "error", { error: "x" })]);
    const action = registry.list().find((a) => a.id === "upload.dismiss");
    expect(action?.label).toBe("Dismiss upload notifications");
    const event = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true });
    expect(handleKeydown(registry, event)).toBe(true);
    expect(clearFinished).toHaveBeenCalledTimes(1);
  });

  it("has no Escape action while only active uploads are showing", () => {
    render([entry(1, "uploading")]);
    expect(registry.list().some((a) => a.id === "upload.dismiss")).toBe(false);
  });
});
