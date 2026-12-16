import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { defaults } from "sveltekit-superforms";
import { valibot } from "sveltekit-superforms/adapters";
import { addTagSchema } from "./tag-schemas.js";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import NoteDetail from "./NoteDetail.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<() => Promise<void>>(async () => {}),
  invalidateAll: vi.fn<() => Promise<void>>(async () => {}),
  put: vi.fn<(id: string, body: string) => Promise<boolean>>(async () => true),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(async () => true),
}));
vi.mock("$app/navigation", () => ({
  goto: mocks.goto,
  invalidateAll: mocks.invalidateAll,
  beforeNavigate: vi.fn<() => void>(),
  afterNavigate: vi.fn<() => void>(),
}));
vi.mock("#lib/notes/client.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/notes/client.js")>()),
  putNoteBody: mocks.put,
}));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));

const note = { id: "n1", name: "Groceries", body: "milk\neggs", createdAt: new Date(2026, 0, 2) };

const tagProps = {
  tags: [] as { id: string; name: string }[],
  knownTags: [] as string[],
  addTagForm: defaults({ name: "" }, valibot(addTagSchema)),
};

describe("NoteDetail", () => {
  it("shows the note's tags with links to the filtered board and a field to add one", async () => {
    render(NoteDetail, {
      ...tagProps,
      tags: [{ id: "t1", name: "recipes" }],
      note,
      boardPage: 1,
      newerId: null,
      olderId: null,
    });
    await expect
      .element(page.getByRole("link", { name: "recipes" }))
      .toHaveAttribute("href", "/?tag=recipes");
    await expect.element(page.getByRole("combobox", { name: "Add a tag" })).toBeVisible();
  });

  beforeEach(() => {
    mocks.goto.mockClear();
    mocks.setTrashed.mockClear();
    mocks.invalidateAll.mockClear();
    mocks.put.mockReset();
    mocks.put.mockResolvedValue(true);
  });

  it("shows the whole note and links back to its board page", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 3, newerId: null, olderId: null });
    await expect.element(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Edit note" })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Board" }))
      .toHaveAttribute("href", "/?page=3");
  });

  it("uses the wide page layout like the image detail", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    expect(document.querySelector("section.panel")?.hasAttribute("data-wide")).toBe(true);
  });

  it("shows the position next to the title when given", async () => {
    render(NoteDetail, {
      ...tagProps,
      note,
      boardPage: 1,
      newerId: null,
      olderId: null,
      position: { current: 2, total: 9 },
    });
    await expect.element(page.getByText("2 of 9")).toBeVisible();
  });

  it("shows the first line only in the header", async () => {
    render(NoteDetail, {
      ...tagProps,
      note: { ...note, name: "milk", body: "milk\neggs" },
      boardPage: 1,
      newerId: null,
      olderId: null,
    });
    await expect.element(page.getByRole("heading", { name: "milk" })).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Edit note" })).toHaveTextContent("eggs");
    await expect
      .element(page.getByRole("button", { name: "Edit note" }))
      .not.toHaveTextContent("milk");
  });

  it("links to the newer and older items and disables the missing end", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: "n0", olderId: null });
    await expect
      .element(page.getByRole("link", { name: "← Newer" }))
      .toHaveAttribute("href", "/items/n0");
    await expect.element(page.getByRole("button", { name: "Older →" })).toBeDisabled();
  });

  it("invites writing more when the note is one line", async () => {
    render(NoteDetail, {
      ...tagProps,
      note: { ...note, name: "milk", body: "milk" },
      boardPage: 1,
      newerId: null,
      olderId: null,
    });
    await expect.element(page.getByText("Click or press Enter to write more")).toBeVisible();
  });

  it("does not step while there is no neighbour", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true }));
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "l", cancelable: true }));
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("steps with the arrow and vim keys", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: "n0", olderId: "n2" });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "ArrowLeft", cancelable: true }));
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/n0");
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "l", cancelable: true }));
    expect(mocks.goto).toHaveBeenLastCalledWith("/items/n2");
  });

  it("places the tags right after the body instead of at the bottom of a tall panel", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    const body = page.getByRole("button", { name: "Edit note" }).element();
    const tags = page.getByRole("heading", { name: "Tags" }).element();
    const gap = tags.getBoundingClientRect().top - body.getBoundingClientRect().bottom;
    expect(gap).toBeLessThan(48);
  });

  it("shows the body as a bordered field aligned with the date line", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    const reader = page.getByRole("button", { name: "Edit note" }).element();
    const style = getComputedStyle(reader);
    const { backgroundColor, boxShadow } = style;
    expect(style.borderTopStyle).toBe("solid");
    expect(style.borderTopWidth).toBe("1px");
    expect(style.boxShadow).not.toBe("none");
    expect(reader.getBoundingClientRect().left).toBe(
      document.querySelector("time")!.getBoundingClientRect().left,
    );

    await page.getByRole("button", { name: "Edit note" }).click();
    const field = getComputedStyle(page.getByRole("textbox", { name: "Note text" }).element());
    expect(field.backgroundColor).toBe(backgroundColor);
    expect(field.boxShadow).toBe(boxShadow);
  });

  it("trashes the note and returns to the board", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    await page.getByRole("button", { name: "Move to trash" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("n1", true);
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith("/"));
  });

  it("trashes with Delete and goes back with Escape", async () => {
    render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(mocks.goto).toHaveBeenCalledWith("/");
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "Delete", cancelable: true }));
    expect(mocks.setTrashed).toHaveBeenCalledWith("n1", true);
  });

  describe("editing", () => {
    const key = (name: string) =>
      handleKeydown(
        registry,
        new KeyboardEvent("keydown", {
          key: name,
          cancelable: true,
          bubbles: true,
        }),
      );

    it("starts editing on click and saves what was typed with Escape", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      const box = page.getByRole("textbox", { name: "Note text" });
      await expect.element(box).toHaveFocus();
      await box.fill("milk\neggs\nbread");
      key("Escape");
      await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledWith("n1", "milk\neggs\nbread"));
      await expect.element(page.getByRole("button", { name: "Edit note" })).toHaveFocus();
      await expect
        .element(page.getByRole("button", { name: "Edit note" }))
        .toHaveTextContent("milk eggs bread");
      expect(mocks.goto).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
    });

    it("starts editing with the Enter action", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      key("Enter");
      await expect.element(page.getByRole("textbox", { name: "Note text" })).toHaveFocus();
    });

    it("autosaves after typing pauses, with one request for rapid typing", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      const box = page.getByRole("textbox", { name: "Note text" });
      await box.fill("a");
      await box.fill("ab");
      await box.fill("abc");
      expect(mocks.put).not.toHaveBeenCalled();
      await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledTimes(1), { timeout: 3000 });
      expect(mocks.put).toHaveBeenCalledWith("n1", "abc");
      await expect.element(page.getByRole("status")).toHaveTextContent("Saved");
    });

    it("finishes editing when clicking outside", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("changed");
      await page.getByRole("heading", { name: "Groceries" }).click();
      await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledWith("n1", "changed"));
      await expect.element(page.getByRole("button", { name: "Edit note" })).toBeVisible();
    });

    it("keeps the edit open and offers a retry when saving fails", async () => {
      mocks.put.mockResolvedValueOnce(false);
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("precious");
      key("Escape");
      await expect.element(page.getByRole("status")).toHaveTextContent("Not saved Retry");
      await expect
        .element(page.getByRole("textbox", { name: "Note text" }))
        .toHaveValue("precious");
      await page.getByRole("button", { name: "Retry" }).click();
      await expect.element(page.getByRole("status")).toHaveTextContent("Saved");
      expect(mocks.put).toHaveBeenLastCalledWith("n1", "precious");
      key("Escape");
      await expect.element(page.getByRole("button", { name: "Edit note" })).toBeVisible();
    });

    it("reverts an emptied note instead of saving it", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("   ");
      key("Escape");
      await expect
        .element(page.getByRole("button", { name: "Edit note" }))
        .toHaveTextContent("milk eggs");
      expect(mocks.put).not.toHaveBeenCalled();
    });

    it("keeps Escape for editing instead of leaving the page", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      key("Escape");
      await expect.element(page.getByRole("button", { name: "Edit note" })).toBeVisible();
      expect(mocks.goto).not.toHaveBeenCalled();
      key("Escape");
      expect(mocks.goto).toHaveBeenCalledWith("/");
    });

    it("trims the text after saving and skips a reload when nothing changed", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      key("Escape");
      await expect.element(page.getByRole("button", { name: "Edit note" })).toBeVisible();
      expect(mocks.invalidateAll).not.toHaveBeenCalled();
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("  padded  ");
      key("Escape");
      await expect
        .element(page.getByRole("button", { name: "Edit note" }))
        .toHaveTextContent("padded");
      await vi.waitFor(() => expect(mocks.invalidateAll).toHaveBeenCalled());
    });

    it("saves pending text when the page is left", async () => {
      const view = await render(NoteDetail, {
        ...tagProps,
        note,
        boardPage: 1,
        newerId: null,
        olderId: null,
      });
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("unsaved");
      await view.unmount();
      await vi.waitFor(() => expect(mocks.put).toHaveBeenCalledWith("n1", "unsaved"));
    });

    it("saves pending text before moving the note to the trash", async () => {
      render(NoteDetail, { ...tagProps, note, boardPage: 1, newerId: null, olderId: null });
      await page.getByRole("button", { name: "Edit note" }).click();
      await page.getByRole("textbox", { name: "Note text" }).fill("last words");
      await page.getByRole("button", { name: "Move to trash" }).click();
      await vi.waitFor(() => expect(mocks.setTrashed).toHaveBeenCalledWith("n1", true));
      expect(mocks.put).toHaveBeenCalledWith("n1", "last words");
    });
  });
});
