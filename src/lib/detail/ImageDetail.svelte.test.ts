import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import { defaults } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { addTagSchema } from "./tag-schemas.js";
import type { DetailData, DetailItem } from "./types.js";
import Page from "./ImageDetail.svelte";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string) => Promise<void>>(),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
  createGroupUploader: vi.fn<
    (target: { targetId: string; isGroup: boolean }) => () => Promise<void>
  >(() => () => Promise.reject(new Error("offline"))),
}));
vi.mock("$app/navigation", () => ({
  goto: mocks.goto,
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
  invalidateAll: vi.fn<() => void>(),
}));
vi.mock("#lib/upload/group-upload.js", () => ({
  createGroupUploader: mocks.createGroupUploader,
}));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));

const base: DetailItem = {
  description: null,
  id: "me",
  title: null,
  originalName: "cat.heic",
  mimeType: "image/heic",
  sizeBytes: 2048,
  capturedAt: null,
  fileLastModified: null,
  createdAt: new Date("2026-12-01T12:00:00Z"),
  latitude: null,
  longitude: null,
  cameraMake: null,
  cameraModel: null,
  groupId: null,
};

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

const data = (overrides: Partial<DetailItem> = {}, nav: Partial<DetailData> = {}): DetailData => ({
  item: { ...base, ...overrides },
  events: [],
  tags: [],
  knownTags: [],
  addTagForm: defaults({ name: "" }, valibot(addTagSchema)),
  newerId: "newer",
  olderId: "older",
  strip: ["newer", "me", "older"],
  boardPage: 2,
  position: { current: 3, total: 30 },
  ...nav,
});

describe("image detail page", () => {
  it("shows the position next to the filename", async () => {
    render(Page, { data: data() });
    await expect.element(page.getByText("3 of 30")).toBeVisible();
  });

  it("shows the filmstrip of neighbouring images with the current one marked", async () => {
    render(Page, { data: data() });
    await expect
      .element(page.getByRole("navigation", { name: "Neighbouring images" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Image 2 (current)" }))
      .toHaveAttribute("aria-current", "true");
  });

  beforeEach(() => {
    mocks.goto.mockReset();
    mocks.setTrashed.mockReset().mockResolvedValue(true);
  });

  it("shows the display copy and the upload date with its source when there is no EXIF", async () => {
    render(Page, { data: data() });
    await expect
      .element(page.getByRole("img", { name: "cat.heic" }))
      .toHaveAttribute("src", "/items/me/display");
    await expect.element(page.getByText("Uploaded")).toBeVisible();
    await expect.element(page.getByText("Location", { exact: true })).not.toBeInTheDocument();
    await expect.element(page.getByText("Camera", { exact: true })).not.toBeInTheDocument();
    await expect.element(page.getByText("2.0 KB")).toBeVisible();
  });

  it("names the page after the title, then the file name", async () => {
    render(Page, { data: data({ title: "Paris trip" }) });
    await expect
      .element(page.getByRole("heading", { name: "Paris trip", exact: true }))
      .toBeVisible();
  });

  it("shows EXIF date, location and camera", async () => {
    render(Page, {
      data: data({
        capturedAt: new Date("2024-05-01T10:00:00Z"),
        latitude: 51.5,
        longitude: -0.12,
        cameraMake: "Apple",
        cameraModel: "iPhone 15",
      }),
    });
    await expect.element(page.getByText("Captured (EXIF)")).toBeVisible();
    await expect.element(page.getByText("51.50000° N, 0.12000° W")).toBeVisible();
    await expect.element(page.getByText("Apple iPhone 15")).toBeVisible();
  });

  it("links to the neighbours and the board page it came from", async () => {
    render(Page, { data: data() });
    await expect
      .element(page.getByRole("link", { name: "← Newer" }))
      .toHaveAttribute("href", "/items/newer");
    await expect
      .element(page.getByRole("link", { name: "Older →" }))
      .toHaveAttribute("href", "/items/older");
    await expect
      .element(page.getByRole("link", { name: "Board" }))
      .toHaveAttribute("href", "/?page=2");
  });

  it("navigates with arrow and vim keys and goes back with Escape", async () => {
    render(Page, { data: data() });
    press("ArrowLeft");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/newer");
    press("l");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/older");
    press("Escape");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=2");
  });

  it("dismisses finished uploads with Escape before leaving the page", async () => {
    render(Page, { data: data() });
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    const files = new DataTransfer();
    files.items.add(new File(["x"], "f.png", { type: "image/png" }));
    input.files = files.files;
    input.dispatchEvent(new Event("change", { bubbles: true }));
    await expect.element(page.getByText("f.png")).toBeVisible();
    await expect.element(page.getByText("1 failed")).toBeVisible();
    press("Escape");
    expect(mocks.goto).not.toHaveBeenCalled();
    await expect.element(page.getByText("f.png")).not.toBeInTheDocument();
  });

  it("disables navigation past either end", async () => {
    render(Page, { data: data({}, { newerId: null, olderId: null }) });
    press("ArrowLeft");
    press("l");
    expect(mocks.goto).not.toHaveBeenCalled();
    await expect.element(page.getByRole("link", { name: "← Newer" })).not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "← Newer" })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: "Older →" })).toBeDisabled();
  });

  it("renders the navigation as secondary buttons with shortcut titles", async () => {
    render(Page, { data: data() });
    for (const [name, title] of [
      ["← Newer", "Newer image (← or h)"],
      ["Board", "Back to the board (Esc)"],
      ["Older →", "Older image (→ or l)"],
    ]) {
      const link = page.getByRole("link", { name });
      await expect.element(link).toHaveClass("button");
      await expect.element(link).toHaveClass("secondary");
      await expect.element(link).toHaveAttribute("title", title);
    }
  });

  it("moves the image to the trash from the button and returns to the board", async () => {
    render(Page, { data: data() });
    await page.getByRole("button", { name: "Move to trash" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("me", true);
    await expect.poll(() => mocks.goto.mock.calls).toEqual([["/?page=2"]]);
  });

  it("styles Move to trash as a danger button apart from the navigation links", async () => {
    render(Page, { data: data() });
    const trash = page.getByRole("button", { name: "Move to trash" });
    await expect.element(trash).toHaveClass("danger");
    await expect
      .element(page.getByRole("navigation", { name: "Image navigation" }).getByRole("button"))
      .not.toBeInTheDocument();
  });

  it("moves the image to the trash with the Delete key", async () => {
    render(Page, { data: data() });
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("me", true);
  });

  it("stays on the image when trashing fails", async () => {
    mocks.setTrashed.mockResolvedValue(false);
    render(Page, { data: data() });
    await page.getByRole("button", { name: "Move to trash" }).click();
    expect(mocks.setTrashed).toHaveBeenCalled();
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("titles the disabled ends and keeps their space", async () => {
    render(Page, { data: data({}, { newerId: null }) });
    const newer = page.getByRole("button", { name: "← Newer" });
    await expect.element(newer).toHaveAttribute("title", "This is the newest image");
    const older = page.getByRole("link", { name: "Older →" });
    expect(newer.element().getBoundingClientRect().width).toBeGreaterThan(0);
    expect(older.element().getBoundingClientRect().width).toBeGreaterThan(0);
  });

  it("titles a disabled Older button when there is no older image", async () => {
    render(Page, { data: data({}, { olderId: null }) });
    await expect
      .element(page.getByRole("button", { name: "Older →" }))
      .toHaveAttribute("title", "This is the oldest image");
  });

  it("makes every navigation control a touch target on coarse pointers", async () => {
    await emulatePointer("coarse");
    try {
      render(Page, { data: data({}, { olderId: null }) });
      const nav = page.getByRole("navigation", { name: "Image navigation" }).element();
      for (const control of nav.children) {
        const box = control.getBoundingClientRect();
        expect(box.width).toBeGreaterThanOrEqual(touchTarget());
        expect(box.height).toBeGreaterThanOrEqual(touchTarget());
      }
    } finally {
      await emulatePointer("fine");
    }
  });

  it("fits the toolbar in a 320px column without horizontal overflow", async () => {
    render(Page, { data: data() });
    const header = document.querySelector("header")!;
    (header.parentElement as HTMLElement).style.width = "320px";
    expect(header.scrollWidth).toBeLessThanOrEqual(header.clientWidth);
  });

  it("shows the item history in the details panel", async () => {
    render(Page, {
      data: data(
        {},
        {
          events: [
            {
              id: "e1",
              kind: "thumbnail_failed",
              source: "generate-thumbnail",
              message: "bad file",
              createdAt: new Date("2026-12-01T12:00:00Z"),
            },
          ],
        },
      ),
    });
    await expect.element(page.getByRole("heading", { name: "History" })).toBeVisible();
    await expect.element(page.getByText("bad file")).toBeVisible();
  });

  it("offers an Add image button and an action that opens the picker", async () => {
    render(Page, { data: data() });
    await expect.element(page.getByRole("button", { name: "Add image" })).toBeVisible();
    const input = page.getByTestId("upload-input").element() as HTMLInputElement;
    const click = vi.spyOn(input, "click").mockImplementation(() => {});
    press("a");
    expect(click).toHaveBeenCalled();
  });

  it("uploads into the item itself for a single image and into its group otherwise", async () => {
    mocks.createGroupUploader.mockClear().mockReturnValue(() => Promise.resolve());
    for (const [overrides, expected] of [
      [{}, { targetId: "me", isGroup: false }],
      [{ groupId: "set1" }, { targetId: "set1", isGroup: true }],
    ] as const) {
      const view = await render(Page, { data: data(overrides) });
      const input = view.container.querySelector<HTMLInputElement>('[data-testid="upload-input"]')!;
      const files = new DataTransfer();
      files.items.add(new File(["x"], "f.png", { type: "image/png" }));
      input.files = files.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      await expect.poll(() => mocks.createGroupUploader.mock.calls.length).toBeGreaterThan(0);
      expect(mocks.createGroupUploader).toHaveBeenLastCalledWith(expected);
      view.unmount();
      mocks.createGroupUploader.mockClear();
    }
  });

  it("styles field labels, section headings and empty states the same way", async () => {
    render(Page, { data: data() });
    const style = (el: Element) => {
      const { fontSize, color, textTransform } = getComputedStyle(el);
      return { fontSize, color, textTransform };
    };
    const label = style(page.getByText("File name", { exact: true }).element());
    expect(style(page.getByRole("heading", { name: "History" }).element())).toEqual(label);
    expect(style(page.getByRole("heading", { name: "Tags" }).element())).toEqual(label);
    expect(style(page.getByText("Nothing recorded yet.").element())).toEqual(
      style(page.getByText("No tags yet.").element()),
    );
  });
});
