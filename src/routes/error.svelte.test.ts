import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import ErrorRoute from "./+error.svelte";

const mocks = vi.hoisted(() => ({
  invalidateAll: vi.fn<() => Promise<void>>(),
  page: { status: 404, error: { message: "Image not found" } as { message: string } | null },
}));

vi.mock("$app/navigation", () => ({ invalidateAll: mocks.invalidateAll }));
vi.mock("$app/state", () => ({ page: mocks.page }));

beforeEach(() => {
  mocks.invalidateAll.mockReset();
  mocks.invalidateAll.mockResolvedValue();
});

describe("root error route", () => {
  it("shows a 404 with a single message, the page title and no retry", async () => {
    mocks.page.status = 404;
    mocks.page.error = { message: "Image not found" };
    render(ErrorRoute);
    await expect.element(page.getByRole("heading", { name: "404 Not found" })).toBeVisible();
    await expect.element(page.getByText("Image not found")).not.toBeInTheDocument();
    await expect.element(page.getByText(/doesn't exist/)).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(document.title).toBe("404 · Magpie");
  });

  it("shows a 500 without its detail and retries by invalidating all data", async () => {
    mocks.page.status = 500;
    mocks.page.error = { message: "connect ECONNREFUSED 10.0.0.1" };
    render(ErrorRoute);
    await expect
      .element(page.getByRole("heading", { name: "500 Something went wrong" }))
      .toBeVisible();
    await expect.element(page.getByText("ECONNREFUSED")).not.toBeInTheDocument();
    expect(document.title).toBe("500 · Magpie");
    await page.getByRole("button", { name: "Try again" }).click();
    expect(mocks.invalidateAll).toHaveBeenCalledOnce();
  });
});
