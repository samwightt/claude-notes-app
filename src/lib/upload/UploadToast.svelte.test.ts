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
    const retry = vi.fn<(id: number) => void>();
    const retryFailed = vi.fn<() => void>();
    component = mount(UploadToast, {
      target: document.body,
      props: { entries, dismiss, clearFinished, retry, retryFailed, hideAfter: 1000, ...hooks },
    });
    flushSync();
    return { dismiss, clearFinished, retry, retryFailed };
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
    [...document.querySelectorAll<HTMLButtonElement>("li button")]
      .find((b) => b.textContent?.trim() === "Dismiss")!
      .click();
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
    const button = [...document.querySelectorAll<HTMLButtonElement>("header button")].find(
      (b) => b.textContent === "Dismiss all",
    )!;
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

  describe("big batches and retry", () => {
    const many = (n: number, status: UploadEntry["status"] = "uploading") =>
      Array.from({ length: n }, (_, i) => entry(i + 1, status, { progress: 0.5 }));

    it("shows every file for small batches", () => {
      render(many(3));
      expect(document.querySelectorAll("li")).toHaveLength(3);
    });

    it("collapses more than three files into a summary with an overall bar", () => {
      render([...many(2, "done"), ...many(3).map((e) => ({ ...e, id: e.id + 10 }))]);
      expect(document.querySelectorAll("li")).toHaveLength(0);
      expect(document.body.textContent).toContain("Uploading 3 of 5");
      const bar = document.querySelector<HTMLProgressElement>(".overall")!;
      expect(bar.value).toBeCloseTo((2 + 1.5) / 5);
      const toggle = document.querySelector<HTMLButtonElement>("button.toggle")!;
      expect(toggle.getAttribute("aria-expanded")).toBe("false");
    });

    it("expands and collapses on demand", () => {
      render(many(5));
      const toggle = document.querySelector<HTMLButtonElement>("button.toggle")!;
      toggle.click();
      flushSync();
      expect(document.querySelectorAll("li")).toHaveLength(5);
      expect(toggle.getAttribute("aria-expanded")).toBe("true");
      toggle.click();
      flushSync();
      expect(document.querySelectorAll("li")).toHaveLength(0);
    });

    it("retries a single file or all failed files", () => {
      const failed = [
        entry(1, "error", { error: "Network problem." }),
        entry(2, "error", { error: "Network problem." }),
      ];
      const { retry, retryFailed } = render(failed);
      const buttons = [...document.querySelectorAll<HTMLButtonElement>("button")];
      buttons.filter((b) => b.textContent?.trim() === "Retry")[0]!.click();
      expect(retry).toHaveBeenCalledWith(1);
      buttons.find((b) => b.textContent?.trim() === "Retry failed")!.click();
      expect(retryFailed).toHaveBeenCalledTimes(1);
    });

    it("registers a retry action only while something has failed", () => {
      const { retryFailed } = render([entry(1, "error", { error: "x" })]);
      const event = new KeyboardEvent("keydown", { key: "r", bubbles: true, cancelable: true });
      expect(handleKeydown(registry, event)).toBe(true);
      expect(retryFailed).toHaveBeenCalledTimes(1);
    });

    it("has no retry action without failures", () => {
      render([entry(1, "done")]);
      expect(registry.list().some((a) => a.id === "upload.retry")).toBe(false);
    });

    it("offers retry from the collapsed summary", () => {
      const { retryFailed } = render([
        ...many(4, "done"),
        entry(9, "error", { error: "Network problem." }),
      ]);
      expect(document.querySelectorAll("li")).toHaveLength(0);
      const button = [...document.querySelectorAll<HTMLButtonElement>("header button")].find(
        (b) => b.textContent?.trim() === "Retry",
      )!;
      button.click();
      expect(retryFailed).toHaveBeenCalledTimes(1);
    });
  });

  describe("failures and ordering", () => {
    const labels = () => [...document.querySelectorAll("li .name")].map((n) => n.textContent);
    const retryButton = () =>
      [...document.querySelectorAll<HTMLButtonElement>("header button")].find((b) =>
        b.textContent?.trim().startsWith("Retry"),
      )!;

    it("lists failed files first, then active, then one row for the successes", () => {
      render(
        [
          entry(1, "done"),
          entry(2, "done"),
          entry(3, "uploading", { progress: 0.2 }),
          entry(4, "error", { error: "Too big." }),
        ],
        { collapseAbove: 10 },
      );
      expect(labels()).toEqual(["f4.png", "f3.png", "2 uploaded"]);
    });

    it("keeps a single success as its own row", () => {
      render([entry(1, "done"), entry(2, "error", { error: "x" })]);
      expect(labels()).toEqual(["f2.png", "f1.png"]);
    });

    it("names the first failure in the collapsed summary", () => {
      render([
        ...Array.from({ length: 4 }, (_, i) => entry(i + 1, "done")),
        entry(8, "error", { error: "This file type isn't supported." }),
        entry(9, "error", { error: "Too big." }),
      ]);
      expect(document.querySelector(".summary")?.textContent).toBe(
        "2 failed: f8.png: This file type isn't supported. and 1 more",
      );
    });

    it("shows the failure summary while uploads are still running", () => {
      render([
        ...Array.from({ length: 4 }, (_, i) => entry(i + 1, "uploading")),
        entry(8, "error", { error: "Too big." }),
      ]);
      expect(document.body.textContent).toContain("Uploading 4 of 5");
      expect(document.querySelector(".summary")?.textContent).toBe("1 failed: f8.png: Too big.");
    });

    it("has no failure summary without failures or when expanded", () => {
      render([entry(1, "uploading")]);
      expect(document.querySelector(".summary")).toBeNull();
    });

    it("hides the failure summary while the list is expanded", () => {
      render([entry(1, "error", { error: "x" })]);
      expect(document.querySelector(".summary")).toBeNull();
    });

    it("makes row Retry secondary while uploading", () => {
      render([entry(1, "uploading"), entry(2, "error", { error: "x" })]);
      const row = document.querySelector<HTMLButtonElement>('li[data-status="error"] button')!;
      expect(row.classList.contains("secondary")).toBe(true);
    });

    it("makes Retry secondary while uploading", () => {
      render([entry(1, "uploading"), entry(2, "error", { error: "x" })]);
      expect(retryButton().classList.contains("secondary")).toBe(true);
    });

    it("makes Retry primary once nothing is uploading", () => {
      render([entry(1, "done"), entry(2, "error", { error: "x" })]);
      expect(retryButton().classList.contains("secondary")).toBe(false);
    });
  });
});
