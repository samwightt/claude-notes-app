import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import GroupDetail from "./GroupDetail.svelte";
import type { DetailItem, GroupDetailData } from "./types.js";
import "../../app.css";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string, options?: unknown) => Promise<void>>(),
}));
vi.mock("$app/navigation", () => ({
  goto: mocks.goto,
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  invalidateAll: vi.fn<() => void>(),
}));

const item = (id: string): DetailItem => ({
  id,
  title: null,
  originalName: `${id}.png`,
  mimeType: "image/png",
  sizeBytes: 1024,
  capturedAt: null,
  fileLastModified: null,
  createdAt: new Date("2026-12-01T12:00:00Z"),
  latitude: null,
  longitude: null,
  cameraMake: null,
  cameraModel: null,
  groupId: null,
});

const data = (position: number, overrides: Partial<GroupDetailData> = {}): GroupDetailData => ({
  kind: "group",
  group: { id: "g1", title: "Comic", description: "Issue one" },
  memberIds: ["a", "b", "c"],
  position,
  item: item(["a", "b", "c"][position - 1]),
  ...overrides,
});

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

function swipe(target: Element, from: number, to: number) {
  const init = { pointerId: 1, pointerType: "touch", bubbles: true };
  target.dispatchEvent(new PointerEvent("pointerdown", { ...init, clientX: from, clientY: 10 }));
  target.dispatchEvent(new PointerEvent("pointerup", { ...init, clientX: to, clientY: 10 }));
}

describe("group detail", () => {
  beforeEach(() => mocks.goto.mockReset().mockResolvedValue());

  it("shows the current image, the position, the group text and the image metadata", async () => {
    render(GroupDetail, { data: data(2) });
    await expect.element(page.getByRole("heading", { name: "Comic", exact: true })).toBeVisible();
    await expect.element(page.getByText("2 / 3")).toBeVisible();
    await expect
      .element(page.getByRole("img", { name: "b.png" }))
      .toHaveAttribute("src", "/items/b/display");
    await expect.element(page.getByText("Issue one")).toBeVisible();
    await expect.element(page.getByText("1.0 KB")).toBeVisible();
  });

  it("links the filmstrip to each position in the group", async () => {
    render(GroupDetail, { data: data(2) });
    await expect
      .element(page.getByRole("link", { name: "Open image 3" }))
      .toHaveAttribute("href", "/items/g1?n=3");
  });

  it("steps with the buttons and stops at the ends", async () => {
    render(GroupDetail, { data: data(1) });
    await expect.element(page.getByRole("button", { name: "← Previous" })).toBeDisabled();
    await page.getByRole("button", { name: "Next →" }).click();
    expect(mocks.goto).toHaveBeenCalledWith("/items/g1?n=2", { reset: false });
  });

  it("disables Next on the last image", async () => {
    render(GroupDetail, { data: data(3) });
    await expect.element(page.getByRole("button", { name: "Next →" })).toBeDisabled();
  });

  it("steps with arrow and vim keys", async () => {
    render(GroupDetail, { data: data(2) });
    press("ArrowRight");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/g1?n=3", { reset: false });
    press("h");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/g1?n=1", { reset: false });
  });

  it("does not step past the ends with the keys", async () => {
    render(GroupDetail, { data: data(1) });
    press("ArrowLeft");
    press("h");
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("steps with swipes", async () => {
    render(GroupDetail, { data: data(2) });
    const stage = page.getByRole("img", { name: "b.png" }).element().parentElement!;
    swipe(stage, 200, 100);
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/g1?n=3", { reset: false });
    swipe(stage, 100, 200);
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/g1?n=1", { reset: false });
  });

  it("says when the group is empty", async () => {
    render(GroupDetail, { data: data(1, { memberIds: [], item: null }) });
    await expect.element(page.getByText("This group has no images yet.")).toBeVisible();
    await expect.element(page.getByText("0 / 0")).toBeVisible();
  });
});
