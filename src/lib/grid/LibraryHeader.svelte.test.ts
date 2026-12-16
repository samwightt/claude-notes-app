import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { createRawSnippet } from "svelte";
import { render } from "vitest-browser-svelte";
import { emulatePointer } from "../../test/pointer.js";
import LibraryHeader from "./LibraryHeader.svelte";

describe("LibraryHeader", () => {
  afterEach(() => emulatePointer("fine"));

  it("names the library and shows the label outside the controls", async () => {
    render(LibraryHeader, { label: "61–120 of 130 images", onupload: () => {} });
    const heading = page.getByRole("heading", { name: "Library 61–120 of 130 images" });
    await expect.element(heading).toBeVisible();
    expect(heading.element().querySelector("button")).toBeNull();
  });

  it("calls onupload from the Upload button", async () => {
    const onupload = vi.fn<() => void>();
    render(LibraryHeader, { onupload });
    await page.getByRole("button", { name: "Upload images" }).click();
    expect(onupload).toHaveBeenCalledOnce();
  });

  it("shows the drop hint on fine pointers", async () => {
    await emulatePointer("fine");
    render(LibraryHeader, { onupload: () => {} });
    await expect.element(page.getByText(/Paste or drop files anywhere/)).toBeVisible();
  });

  it("puts the hint after the Upload button so it reads as a complete phrase", async () => {
    await emulatePointer("fine");
    render(LibraryHeader, { onupload: () => {} });
    const button = page.getByRole("button", { name: "Upload images" }).element();
    const hint = page.getByText(/Paste or drop files anywhere/).element();
    expect(button.compareDocumentPosition(hint) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(hint.textContent).toBe("Paste or drop files anywhere");
  });

  it("hides the drop hint by CSS on touch devices but keeps Upload", async () => {
    await emulatePointer("coarse");
    render(LibraryHeader, { onupload: () => {} });
    await expect.element(page.getByRole("button", { name: "Upload images" })).toBeVisible();
    await expect.element(page.getByText(/Paste or drop files anywhere/)).not.toBeVisible();
  });

  it("shows the long-press hint only on touch devices", async () => {
    await emulatePointer("coarse");
    render(LibraryHeader, {});
    await expect.element(page.getByText("Touch and hold a tile to select")).toBeVisible();
  });

  it("hides the long-press hint on fine pointers", async () => {
    await emulatePointer("fine");
    render(LibraryHeader, {});
    await expect.element(page.getByText("Touch and hold a tile to select")).not.toBeVisible();
  });

  it("has no Upload button or hint without onupload", async () => {
    render(LibraryHeader, {});
    await expect.element(page.getByRole("heading", { name: "Library" })).toBeVisible();
    expect(page.getByRole("button").elements()).toHaveLength(0);
    expect(document.body.textContent).not.toContain("drop files");
  });

  it("keeps page actions in the same row, before Upload and the density switch", async () => {
    const actions = createRawSnippet(() => ({ render: () => "<button>Add link</button>" }));
    render(LibraryHeader, { onupload: () => {}, density: "comfortable", actions });
    const header = page.getByRole("banner").element();
    const names = [...header.querySelectorAll("button")].map((b) => b.textContent?.trim());
    expect(names.slice(0, 2)).toEqual(["Add link", "Upload images"]);
    expect(names.at(-1)).toBe("Large");
  });
});
