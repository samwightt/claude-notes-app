import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { defaults } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { addTagSchema } from "#lib/detail/tag-schemas.js";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import type { LinkDetailData } from "./detail.js";
import LinkDetail from "./LinkDetail.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string) => Promise<void>>(),
  invalidateAll: vi.fn<() => Promise<void>>(),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(),
  saveLinkText: vi.fn<(id: string, text: unknown) => Promise<boolean>>(),
  requestLinkRefetch: vi.fn<(id: string) => Promise<boolean>>(),
}));
vi.mock("$app/navigation", () => ({
  goto: mocks.goto,
  invalidateAll: mocks.invalidateAll,
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
}));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));
vi.mock("./detail.js", () => ({
  saveLinkText: mocks.saveLinkText,
  requestLinkRefetch: mocks.requestLinkRefetch,
}));

const data = (
  link: Partial<LinkDetailData["link"]> = {},
  nav: Partial<LinkDetailData> = {},
): LinkDetailData => ({
  link: {
    id: "l1",
    url: "https://example.com/post",
    host: "example.com",
    title: "A fine post",
    description: "About things",
    siteName: "Example",
    status: "ready",
    fetchError: null,
    hasImage: true,
    hasFavicon: true,
    createdAt: new Date("2026-12-01T12:00:00Z"),
    fetchedAt: new Date("2026-12-02T12:00:00Z"),
    ...link,
  },
  tags: [],
  knownTags: [],
  addTagForm: defaults({ name: "" }, valibot(addTagSchema)),
  newerId: "newer",
  olderId: "older",
  boardPage: 2,
  position: { current: 3, total: 30 },
  ...nav,
});

function press(key: string) {
  handleKeydown(registry, new KeyboardEvent("keydown", { key, cancelable: true }));
}

describe("LinkDetail", () => {
  it("shows the link's tags and a field to add one", async () => {
    render(LinkDetail, { data: data({}, { tags: [{ id: "t1", name: "read later" }] }) });
    await expect
      .element(page.getByRole("link", { name: "read later" }))
      .toHaveAttribute("href", "/?tag=read+later");
    await expect.element(page.getByRole("combobox", { name: "Add a tag" })).toBeVisible();
  });

  beforeEach(() => {
    for (const mock of Object.values(mocks)) mock.mockReset();
    mocks.setTrashed.mockResolvedValue(true);
    mocks.saveLinkText.mockResolvedValue(true);
    mocks.requestLinkRefetch.mockResolvedValue(true);
    mocks.invalidateAll.mockResolvedValue();
  });

  it("shows the preview, details and an original link that opens in a new tab", async () => {
    render(LinkDetail, { data: data() });
    await expect
      .element(page.getByRole("img", { name: "Preview of A fine post" }))
      .toHaveAttribute("src", "/items/l1/preview");
    await expect.element(page.getByRole("heading", { name: "A fine post" })).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: "Title" })).toHaveValue("A fine post");
    await expect
      .element(page.getByRole("textbox", { name: "Description" }))
      .toHaveValue("About things");
    const address = page.getByRole("link", { name: "https://example.com/post" });
    await expect.element(address).toHaveAttribute("target", "_blank");
    await expect.element(address).toHaveAttribute("rel", "noopener noreferrer");
    await expect.element(page.getByText("Last fetched")).toBeVisible();
  });

  it("uses the wide page layout like the image detail", async () => {
    render(LinkDetail, { data: data() });
    expect(document.querySelector("section.panel")?.hasAttribute("data-wide")).toBe(true);
  });

  it("shows the position next to the title", async () => {
    render(LinkDetail, { data: data() });
    await expect.element(page.getByText("3 of 30")).toBeVisible();
  });

  it("shows the error and offers Refetch when the fetch failed", async () => {
    render(LinkDetail, {
      data: data({ status: "failed", fetchError: "HTTP 404", hasImage: false }),
    });
    await expect.element(page.getByText("Could not fetch this page.")).toBeVisible();
    await expect.element(page.getByText("HTTP 404")).toBeVisible();
    await page.getByRole("button", { name: "Refetch" }).click();
    expect(mocks.requestLinkRefetch).toHaveBeenCalledWith("l1");
    expect(mocks.invalidateAll).toHaveBeenCalled();
  });

  it.each(["ready", "pending", "failed"] as const)(
    "keeps Refetch secondary and in the actions row when %s, with one primary button",
    (status) => {
      render(LinkDetail, { data: data({ status, fetchError: "HTTP 404" }) });
      const refetch = page.getByRole("button", { name: "Refetch" }).element();
      expect(refetch.classList.contains("secondary")).toBe(true);
      expect(refetch.closest(".actions")).not.toBeNull();
      const primaries = [...document.querySelectorAll("aside .button, aside button")].filter(
        (el) => el.matches(".button, button:not(.secondary)") && !el.closest("form"),
      );
      expect(primaries).toHaveLength(1);
    },
  );

  it("shows the failure in a bordered error notice", async () => {
    render(LinkDetail, { data: data({ status: "failed", fetchError: "HTTP 404" }) });
    const notice = page.getByRole("alert").element();
    expect(getComputedStyle(notice).borderTopWidth).toBe("1px");
    expect(notice.textContent).toContain("Could not fetch this page.");
  });

  it("shows a pending state and disables Refetch while fetching", async () => {
    render(LinkDetail, { data: data({ status: "pending", fetchedAt: null }) });
    await expect.element(page.getByText("Fetching the page…")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Refetch" })).toBeDisabled();
    press("f");
    expect(mocks.requestLinkRefetch).not.toHaveBeenCalled();
  });

  it("shows a pending Refetch as a plain disabled button, not as busy", async () => {
    render(LinkDetail, { data: data({ status: "pending", fetchedAt: null }) });
    const refetch = page.getByRole("button", { name: "Refetch" });
    await expect.element(refetch).toBeDisabled();
    await expect.element(refetch).toHaveAttribute("aria-busy", "false");
    expect(getComputedStyle(refetch.element()).animationName).toBe("none");
    expect(getComputedStyle(refetch.element()).cursor).toBe("not-allowed");
  });

  it("shows Refetch as busy only while the user's own request is running", async () => {
    let finish: (ok: boolean) => void = () => {};
    mocks.requestLinkRefetch.mockReturnValue(new Promise<boolean>((resolve) => (finish = resolve)));
    render(LinkDetail, { data: data() });
    const refetch = page.getByRole("button", { name: "Refetch" });
    await expect.element(refetch).toHaveAttribute("aria-busy", "false");
    await refetch.click();
    await expect.element(refetch).toHaveAttribute("aria-busy", "true");
    finish(true);
    await expect.element(refetch).toHaveAttribute("aria-busy", "false");
  });

  it("fills the form from a finished fetch unless the user has typed", async () => {
    const screen = await render(LinkDetail, {
      data: data({ status: "pending", title: null, description: null }),
    });
    await expect.element(page.getByRole("textbox", { name: "Title" })).toHaveValue("");
    await screen.rerender({ data: data({ title: "Fetched", description: "Desc" }) });
    await expect.element(page.getByRole("textbox", { name: "Title" })).toHaveValue("Fetched");
    await expect.element(page.getByRole("button", { name: "Save changes" })).toBeDisabled();
    await page.getByRole("textbox", { name: "Title" }).fill("Mine");
    await screen.rerender({ data: data({ title: "Fetched again" }) });
    await expect.element(page.getByRole("textbox", { name: "Title" })).toHaveValue("Mine");
  });

  it("polls while pending and gives up after a while", async () => {
    vi.useFakeTimers();
    try {
      render(LinkDetail, { data: data({ status: "pending", fetchedAt: null }) });
      await vi.advanceTimersByTimeAsync(2000 * 3);
      expect(mocks.invalidateAll).toHaveBeenCalledTimes(3);
      await vi.advanceTimersByTimeAsync(2000 * 100);
      expect(mocks.invalidateAll).toHaveBeenCalledTimes(60);
    } finally {
      vi.useRealTimers();
    }
  });

  it("saves edited title and description", async () => {
    render(LinkDetail, { data: data() });
    const save = page.getByRole("button", { name: "Save changes" });
    await expect.element(save).toBeDisabled();
    await page.getByRole("textbox", { name: "Title" }).fill("Mine");
    await save.click();
    expect(mocks.saveLinkText).toHaveBeenCalledWith("l1", {
      title: "Mine",
      description: "About things",
    });
  });

  it("disables Save changes again when an edit is reverted", async () => {
    render(LinkDetail, { data: data() });
    const save = page.getByRole("button", { name: "Save changes" });
    const title = page.getByRole("textbox", { name: "Title" });
    await title.fill("Different");
    await expect.element(save).toBeEnabled();
    await title.fill("A fine post");
    await expect.element(save).toBeDisabled();
  });

  it("moves to the trash and returns to the board page", async () => {
    render(LinkDetail, { data: data() });
    await page.getByRole("button", { name: "Move to trash" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("l1", true);
    expect(mocks.goto).toHaveBeenCalledWith("/?page=2");
  });

  it("registers its actions, with arrow and vim navigation", async () => {
    render(LinkDetail, { data: data() });
    const labels = registry.list().map((action) => action.label);
    expect(labels).toEqual(
      expect.arrayContaining([
        "Open link in a new tab",
        "Copy link address",
        "Refetch link details",
        "Move link to trash",
        "Newer item",
        "Older item",
        "Back to the board",
      ]),
    );
    press("h");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/newer");
    press("ArrowRight");
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/older");
    press("Escape");
    expect(mocks.goto).toHaveBeenLastCalledWith("/?page=2");
    press("Delete");
    expect(mocks.setTrashed).toHaveBeenCalledWith("l1", true);
  });

  it("opens the original in a new tab and copies the address from the keyboard", async () => {
    render(LinkDetail, { data: data() });
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    press("o");
    expect(open).toHaveBeenCalledWith("https://example.com/post", "_blank", "noopener,noreferrer");
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    press("c");
    await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith("https://example.com/post"));
    open.mockRestore();
    writeText.mockRestore();
  });

  it("disables Newer and Older at the ends", async () => {
    render(LinkDetail, { data: data({}, { newerId: null, olderId: null }) });
    await expect.element(page.getByRole("button", { name: "← Newer" })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: "Older →" })).toBeDisabled();
  });
});
