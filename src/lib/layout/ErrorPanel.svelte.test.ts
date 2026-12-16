import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import ErrorPanel from "./ErrorPanel.svelte";

describe("ErrorPanel", () => {
  it("shows not found with a link to the library and no retry", async () => {
    render(ErrorPanel, { status: 404, detail: "Image not found" });
    await expect.element(page.getByRole("heading", { name: "404 Not found" })).toBeVisible();
    await expect.element(page.getByText("Image not found")).not.toBeInTheDocument();
    await expect.element(page.getByText(/doesn't exist/)).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Back to library" }))
      .toHaveAttribute("href", "/");
    await expect.element(page.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("shows the detail for client errors where it adds information", async () => {
    render(ErrorPanel, { status: 409, detail: "Item is already in the trash" });
    await expect.element(page.getByText("Item is already in the trash")).toBeVisible();
  });

  it("shows no access for 403", async () => {
    render(ErrorPanel, { status: 403 });
    await expect.element(page.getByRole("heading", { name: "403 No access" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("offers Try again for server errors", async () => {
    const onretry = vi.fn<() => void>();
    render(ErrorPanel, { status: 500, detail: "Internal Error", onretry });
    await expect.element(page.getByText("Internal Error")).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("heading", { name: "500 Something went wrong" }))
      .toBeVisible();
    await page.getByRole("button", { name: "Try again" }).click();
    expect(onretry).toHaveBeenCalledOnce();
  });
});
