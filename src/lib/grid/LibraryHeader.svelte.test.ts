import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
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
    await expect.element(page.getByText(/drop files anywhere/)).toBeVisible();
  });

  it("hides the drop hint by CSS on touch devices but keeps Upload", async () => {
    await emulatePointer("coarse");
    render(LibraryHeader, { onupload: () => {} });
    await expect.element(page.getByRole("button", { name: "Upload images" })).toBeVisible();
    await expect.element(page.getByText(/drop files anywhere/)).not.toBeVisible();
  });

  it("has no Upload button or hint without onupload", async () => {
    render(LibraryHeader, {});
    await expect.element(page.getByRole("heading", { name: "Library" })).toBeVisible();
    expect(page.getByRole("button").elements()).toHaveLength(0);
    expect(document.body.textContent).not.toContain("drop files");
  });
});
