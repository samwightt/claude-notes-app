import { page } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import { render } from "vitest-browser-svelte";
import TrashList from "./TrashList.svelte";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";

const mocks = vi.hoisted(() => ({
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
}));
vi.mock("./client.js", () => ({ setTrashed: mocks.setTrashed }));

describe("TrashList", () => {
  afterEach(() => emulatePointer("fine"));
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

  it("sizes its buttons for touch only with a coarse pointer", async () => {
    render(TrashList, { images: [{ id: "a", name: "a.png", daysLeft: 12 }] });
    const button = page.getByRole("button", { name: "Restore a.png" }).element();
    await emulatePointer("fine");
    expect(button.getBoundingClientRect().height).toBeLessThan(touchTarget());
    await emulatePointer("coarse");
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
    await emulatePointer("fine");
  });
});
