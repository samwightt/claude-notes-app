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
    render(TrashList, { items: [] });
    await expect.element(page.getByText("The trash is empty.")).toBeVisible();
  });

  it("shows the days left and restores an image", async () => {
    render(TrashList, {
      items: [
        { id: "a", kind: "image", name: "a.png", excerpt: null, daysLeft: 12 },
        { id: "b", kind: "image", name: null, excerpt: null, daysLeft: 1 },
      ],
    });
    await expect.element(page.getByText("12 days left")).toBeVisible();
    await expect.element(page.getByText("1 day left")).toBeVisible();
    await page.getByRole("button", { name: "Restore a.png" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("a", false);
  });

  it("shows a trashed note's text and restores it", async () => {
    render(TrashList, {
      items: [{ id: "n", kind: "note", name: "Memo", excerpt: "Memo body", daysLeft: 5 }],
    });
    await expect.element(page.getByText("Memo body")).toBeVisible();
    await page.getByRole("button", { name: "Restore Memo" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("n", false);
  });

  it("restores the most recently trashed image with r", async () => {
    render(TrashList, {
      items: [{ id: "a", kind: "image", name: "a.png", excerpt: null, daysLeft: 3 }],
    });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "r", cancelable: true }));
    expect(mocks.setTrashed).toHaveBeenCalledWith("a", false);
  });

  it("shows each file name with the full name as a tooltip", async () => {
    render(TrashList, {
      items: [
        { id: "a", kind: "image" as const, name: "holiday-photo.png", excerpt: null, daysLeft: 10 },
      ],
    });
    const name = page.getByText("holiday-photo.png");
    await expect.element(name).toBeVisible();
    await expect.element(name).toHaveAttribute("title", "holiday-photo.png");
  });

  it("marks the days-left badge as low at three days or fewer", async () => {
    render(TrashList, {
      items: [
        { id: "a", kind: "image" as const, name: "a.png", excerpt: null, daysLeft: 3 },
        { id: "b", kind: "image" as const, name: "b.png", excerpt: null, daysLeft: 4 },
      ],
    });
    await expect.element(page.getByText("3 days left")).toHaveClass(/low/);
    await expect.element(page.getByText("4 days left")).not.toHaveClass(/low/);
  });

  it("sizes its buttons for touch only with a coarse pointer", async () => {
    render(TrashList, {
      items: [{ id: "a", kind: "image", name: "a.png", excerpt: null, daysLeft: 12 }],
    });
    const button = page.getByRole("button", { name: "Restore a.png" }).element();
    await emulatePointer("fine");
    expect(button.getBoundingClientRect().height).toBeLessThan(touchTarget());
    await emulatePointer("coarse");
    expect(button.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
    await emulatePointer("fine");
  });

  it("falls back to Untitled and warns when nothing is left", async () => {
    render(TrashList, {
      items: [{ id: "a", kind: "image" as const, name: null, excerpt: null, daysLeft: 0 }],
    });
    await expect.element(page.getByText("Untitled")).toBeVisible();
    await expect.element(page.getByText("Deleting soon")).toHaveClass(/low/);
  });
});
