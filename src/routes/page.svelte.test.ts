import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Page from "./+page.svelte";

vi.mock("$app/navigation", () => ({ invalidateAll: vi.fn<() => Promise<void>>() }));

describe("library page", () => {
  it("shows the empty state with a single upload path when nothing is saved", async () => {
    render(Page, { data: { images: [], total: 0, page: 1, pages: 1 } } as never);
    await expect.element(page.getByText("Nothing saved yet.")).toBeVisible();
    await expect.element(page.getByText(/press/)).toBeVisible();
  });
});
