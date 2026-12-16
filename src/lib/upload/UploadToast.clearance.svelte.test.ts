import "../../app.css";
import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import ToastStack from "#lib/toast/ToastStack.svelte";
import { createRawSnippet } from "svelte";
import UploadToast from "./UploadToast.svelte";
import type { UploadEntry } from "./upload-queue.svelte.js";

function entries(n: number, status: UploadEntry["status"], error: string | null = null) {
  return Array.from(
    { length: n },
    (_, i) =>
      ({ id: i + 1, name: `file-${i + 1}.png`, status, progress: 0.5, error }) as UploadEntry,
  );
}

const noChildren = createRawSnippet(() => ({ render: () => "<span></span>" }));
const props = {
  dismiss: vi.fn<(id: number) => void>(),
  clearFinished: vi.fn<() => void>(),
  retry: vi.fn<(id: number) => void>(),
  retryFailed: vi.fn<() => void>(),
};

describe("UploadToast layout", () => {
  beforeEach(() => {
    render(ToastStack, { props: { children: noChildren } });
  });
  afterEach(() => page.viewport(414, 896));

  it("reserves page space for the toast while it is shown", async () => {
    const screen = await render(UploadToast, {
      props: { ...props, entries: entries(2, "uploading") },
    });
    await expect
      .poll(() => document.documentElement.style.getPropertyValue("--toast-clearance"))
      .toMatch(/^calc\([\d.]+px \+/);
    await screen.unmount();
    await expect
      .poll(() => document.documentElement.style.getPropertyValue("--toast-clearance"))
      .toBe("");
  });

  it("releases the space once the uploads are gone", async () => {
    const screen = await render(UploadToast, {
      props: { ...props, entries: entries(2, "uploading") },
    });
    await expect
      .poll(() => document.documentElement.style.getPropertyValue("--toast-clearance"))
      .not.toBe("");
    await screen.rerender({ ...props, entries: [] });
    await expect
      .poll(() => document.documentElement.style.getPropertyValue("--toast-clearance"))
      .toBe("");
  });

  it("scrolls the file list inside the viewport on a phone", async () => {
    await page.viewport(390, 844);
    render(UploadToast, {
      props: { ...props, entries: entries(30, "error", "Network problem."), collapseAbove: 100 },
    });
    await expect.element(page.getByRole("region", { name: "Uploads" })).toBeVisible();
    const toast = document.querySelector("section")!;
    expect(toast.parentElement).toBe(document.querySelector(".stack"));
    const list = toast.querySelector("ul")!;
    await expect
      .poll(() => toast.getBoundingClientRect().bottom)
      .toBeLessThanOrEqual(window.innerHeight);
    expect(toast.getBoundingClientRect().top).toBeGreaterThanOrEqual(0);
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
  });
});
