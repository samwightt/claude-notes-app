import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import StorageUsage from "./StorageUsage.svelte";

const usage = {
  originals: { count: 3, bytes: 5 * 1024 * 1024 },
  displays: { count: 1, bytes: 512 * 1024 },
  thumbnails: { count: 3, bytes: 90 * 1024 },
  totalBytes: 5 * 1024 * 1024 + 512 * 1024 + 90 * 1024,
};

describe("StorageUsage", () => {
  it("shows the total and a row per kind of file with counts and sizes", async () => {
    render(StorageUsage, { usage });
    await expect.element(page.getByText("5.6 MB")).toBeVisible();
    await expect.element(page.getByRole("row", { name: "Originals 3 files 5.0 MB" })).toBeVisible();
    await expect
      .element(page.getByRole("row", { name: "Display copies 1 file 512 KB" }))
      .toBeVisible();
    await expect.element(page.getByRole("row", { name: "Thumbnails 3 files 90 KB" })).toBeVisible();
  });

  it("shows zeros for an empty library", async () => {
    render(StorageUsage, {
      usage: {
        originals: { count: 0, bytes: 0 },
        displays: { count: 0, bytes: 0 },
        thumbnails: { count: 0, bytes: 0 },
        totalBytes: 0,
      },
    });
    await expect.element(page.getByText("0 B used by your library")).toBeVisible();
    await expect.element(page.getByRole("row", { name: "Originals 0 files 0 B" })).toBeVisible();
  });
});
