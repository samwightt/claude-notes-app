import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import { render } from "vitest-browser-svelte";
import TrashList from "./TrashList.svelte";

const mocks = vi.hoisted(() => ({
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
}));
vi.mock("./client.js", () => ({ setTrashed: mocks.setTrashed }));

describe("TrashList", () => {
  beforeEach(() => mocks.setTrashed.mockReset().mockResolvedValue(true));

  it("says when the trash is empty", async () => {
    render(TrashList, { images: [] });
    await expect.element(page.getByText("The trash is empty.")).toBeVisible();
  });

  it("shows the days left and restores an image", async () => {
    render(TrashList, {
      images: [
        { id: "a", name: "a.png", daysLeft: 12 },
        { id: "b", name: null, daysLeft: 1 },
      ],
    });
    await expect.element(page.getByText("12 days left")).toBeVisible();
    await expect.element(page.getByText("1 day left")).toBeVisible();
    await page.getByRole("button", { name: "Restore a.png" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("a", false);
  });

  it("restores the most recently trashed image with r", async () => {
    render(TrashList, { images: [{ id: "a", name: "a.png", daysLeft: 3 }] });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "r", cancelable: true }));
    expect(mocks.setTrashed).toHaveBeenCalledWith("a", false);
  });
});
