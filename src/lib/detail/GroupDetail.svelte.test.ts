import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import { defaults } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import GroupDetail from "./GroupDetail.svelte";
import { addTagSchema } from "./tag-schemas.js";
import type { DetailItem, GroupDetailData } from "./types.js";
import "../../app.css";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string, options?: unknown) => Promise<void>>(),
  invalidateAll: vi.fn<() => Promise<void>>(),
  moveMember: vi.fn<(id: string, position: number) => Promise<boolean>>(),
  removeMember: vi.fn<(id: string) => Promise<boolean>>(),
  ungroup: vi.fn<(id: string) => Promise<boolean>>(),
}));
vi.mock("$app/navigation", () => ({
  goto: mocks.goto,
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  invalidateAll: mocks.invalidateAll,
}));
vi.mock("./group-edit.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./group-edit.js")>()),
  moveMember: mocks.moveMember,
  removeMember: mocks.removeMember,
  ungroup: mocks.ungroup,
}));

const item = (id: string): DetailItem => ({
  id,
  title: null,
  description: null,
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
  events: [],
  tags: [],
  knownTags: [],
  addTagForm: defaults({ name: "" }, valibot(addTagSchema)),
  ...overrides,
});

function press(key: string, init: KeyboardEventInit = {}) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true, ...init }));
}

function swipe(target: Element, from: number, to: number) {
  const init = { pointerId: 1, pointerType: "touch", bubbles: true };
  target.dispatchEvent(new PointerEvent("pointerdown", { ...init, clientX: from, clientY: 10 }));
  target.dispatchEvent(new PointerEvent("pointerup", { ...init, clientX: to, clientY: 10 }));
}

describe("group detail", () => {
  beforeEach(() => {
    mocks.goto.mockReset().mockResolvedValue();
    mocks.invalidateAll.mockReset().mockResolvedValue();
    mocks.moveMember.mockReset().mockResolvedValue(true);
    mocks.removeMember.mockReset().mockResolvedValue(true);
    mocks.ungroup.mockReset().mockResolvedValue(true);
  });

  it("shows the current image, the position, the group text and the image metadata", async () => {
    render(GroupDetail, { data: data(2) });
    await expect.element(page.getByRole("heading", { name: "Comic", exact: true })).toBeVisible();
    await expect.element(page.getByText("2 of 3")).toBeVisible();
    await expect
      .element(page.getByRole("img", { name: "b.png" }))
      .toHaveAttribute("src", "/items/b/display");
    await expect.element(page.getByText("Issue one")).toBeVisible();
    await expect.element(page.getByText("1.0 KB")).toBeVisible();
  });

  it("labels the group description and shows the file name once", async () => {
    render(GroupDetail, { data: data(2) });
    await expect.element(page.getByText("Group description")).toBeVisible();
    await expect.element(page.getByText("File name")).toBeVisible();
    expect(page.getByText("b.png", { exact: true }).elements()).toHaveLength(1);
  });

  it("shows the current image's history and tags", async () => {
    render(GroupDetail, {
      data: data(2, {
        events: [
          {
            id: "e1",
            kind: "uploaded",
            source: "user",
            message: null,
            createdAt: new Date("2026-12-01T12:00:00Z"),
          },
        ],
        tags: [{ id: "t1", name: "Trip" }],
      }),
    });
    await expect.element(page.getByRole("heading", { name: "History" })).toBeVisible();
    await expect.element(page.getByText("Uploaded", { exact: true }).first()).toBeVisible();
    await expect.element(page.getByRole("link", { name: "Trip" })).toBeVisible();
    await expect.element(page.getByLabelText("Add a tag")).toBeVisible();
  });

  it("links the filmstrip to each position in the group", async () => {
    render(GroupDetail, { data: data(2) });
    await expect
      .element(page.getByRole("link", { name: "Open image 3" }))
      .toHaveAttribute("href", "/items/g1?n=3");
  });

  it("links Previous and Next to the neighbouring positions and disables them at the ends", async () => {
    const shown = await render(GroupDetail, { data: data(1) });
    await expect.element(page.getByRole("button", { name: "← Previous" })).toBeDisabled();
    await expect
      .element(page.getByRole("link", { name: "Next →" }))
      .toHaveAttribute("href", "/items/g1?n=2");
    shown.unmount();
    render(GroupDetail, { data: data(3) });
    await expect.element(page.getByRole("button", { name: "Next →" })).toBeDisabled();
    await expect
      .element(page.getByRole("link", { name: "← Previous" }))
      .toHaveAttribute("href", "/items/g1?n=2");
  });

  it("goes back to the board with Escape", async () => {
    render(GroupDetail, { data: data(2) });
    press("Escape");
    expect(mocks.goto).toHaveBeenCalledWith("/");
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
    await expect.element(page.getByText(/ of /)).not.toBeInTheDocument();
  });

  describe("editing", () => {
    async function edit(position = 2) {
      render(GroupDetail, { data: data(position) });
      await page.getByRole("button", { name: "Edit group" }).click();
    }

    it("lists the images with the current one selected", async () => {
      await edit();
      await expect.element(page.getByRole("list", { name: "Images in the group" })).toBeVisible();
      await expect
        .element(page.getByRole("button", { name: "Image 2", exact: true }))
        .toHaveAttribute("aria-pressed", "true");
      await expect.element(page.getByRole("button", { name: "Done" })).toBeVisible();
    });

    it("moves an image with its buttons and refreshes", async () => {
      await edit();
      await page.getByRole("button", { name: "Move image 2 earlier" }).click();
      expect(mocks.moveMember).toHaveBeenCalledWith("b", 0);
      await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
    });

    it("disables moving past the ends", async () => {
      await edit();
      await expect
        .element(page.getByRole("button", { name: "Move image 1 earlier" }))
        .toBeDisabled();
      await expect.element(page.getByRole("button", { name: "Move image 3 later" })).toBeDisabled();
    });

    it("moves the selected image with Shift+arrow and its vim keys", async () => {
      await edit();
      press("ArrowRight", { shiftKey: true });
      expect(mocks.moveMember).toHaveBeenLastCalledWith("b", 2);
      press("H", { shiftKey: true });
      expect(mocks.moveMember).toHaveBeenLastCalledWith("b", 0);
    });

    it("selects another image with the arrow and vim keys, then moves it", async () => {
      await edit(1);
      press("j");
      press("ArrowDown");
      press("L", { shiftKey: true });
      expect(mocks.moveMember).not.toHaveBeenCalled();
      press("k");
      press("H", { shiftKey: true });
      expect(mocks.moveMember).toHaveBeenLastCalledWith("b", 0);
    });

    it("reorders by dropping a row on another", async () => {
      await edit();
      const rows = page.getByRole("listitem");
      const dataTransfer = new DataTransfer();
      rows
        .nth(2)
        .element()
        .dispatchEvent(new DragEvent("dragstart", { dataTransfer, bubbles: true }));
      rows
        .nth(0)
        .element()
        .dispatchEvent(new DragEvent("drop", { dataTransfer, bubbles: true, cancelable: true }));
      expect(mocks.moveMember).toHaveBeenCalledWith("c", 0);
    });

    it("removes an image with its button or the x key", async () => {
      await edit();
      await page.getByRole("button", { name: "Remove image 3 from the group" }).click();
      expect(mocks.removeMember).toHaveBeenCalledWith("c");
      press("x");
      expect(mocks.removeMember).toHaveBeenLastCalledWith("b");
    });

    it("selects the next image after a removal and announces moves", async () => {
      await edit();
      press("x");
      await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
      await expect
        .element(page.getByRole("button", { name: "Image 3", exact: true }))
        .toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Move image 2 later" }).click();
      await expect.element(page.getByRole("status")).toHaveTextContent("Moved to position 3 of 3");
    });

    it("leaves the group page when the last image is removed", async () => {
      render(GroupDetail, { data: data(1, { memberIds: ["a"] }) });
      await page.getByRole("button", { name: "Edit group" }).click();
      await page.getByRole("button", { name: "Remove image 1 from the group" }).click();
      await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith("/"));
    });

    it("asks before ungrouping and then returns to the board", async () => {
      await edit();
      press("U", { shiftKey: true });
      expect(mocks.ungroup).not.toHaveBeenCalled();
      await expect.element(page.getByText(/Ungroup 3 images\?/)).toBeVisible();
      await page.getByRole("button", { name: "Cancel" }).click();
      expect(mocks.ungroup).not.toHaveBeenCalled();
      press("U", { shiftKey: true });
      await page.getByRole("button", { name: "Ungroup", exact: true }).click();
      expect(mocks.ungroup).toHaveBeenCalledWith("g1");
      await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith("/"));
    });

    it("ignores the edit keys outside edit mode", async () => {
      render(GroupDetail, { data: data(2) });
      press("x");
      press("H", { shiftKey: true });
      expect(mocks.removeMember).not.toHaveBeenCalled();
      expect(mocks.moveMember).not.toHaveBeenCalled();
      press("e");
      await expect.element(page.getByRole("button", { name: "Done" })).toBeVisible();
    });

    it("shows an error when a change fails", async () => {
      mocks.moveMember.mockResolvedValue(false);
      await edit();
      await page.getByRole("button", { name: "Move image 2 later" }).click();
      await vi.waitFor(() => expect(mocks.moveMember).toHaveBeenCalled());
      expect(mocks.invalidateAll).not.toHaveBeenCalled();
    });
  });
});
