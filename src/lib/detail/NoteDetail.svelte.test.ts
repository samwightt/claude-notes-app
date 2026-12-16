import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import NoteDetail from "./NoteDetail.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<() => Promise<void>>(async () => {}),
  setTrashed: vi.fn<(id: string, trashed: boolean) => Promise<boolean>>(async () => true),
}));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));
vi.mock("#lib/trash/client.js", () => ({ setTrashed: mocks.setTrashed }));

const note = { id: "n1", name: "Groceries", body: "milk\neggs", createdAt: new Date(2026, 0, 2) };

describe("NoteDetail", () => {
  beforeEach(() => {
    mocks.goto.mockClear();
    mocks.setTrashed.mockClear();
  });

  it("shows the whole note and links back to its board page", async () => {
    render(NoteDetail, { note, boardPage: 3 });
    await expect.element(page.getByRole("heading", { name: "Groceries" })).toBeVisible();
    await expect.element(page.getByText("milk eggs")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Board" }))
      .toHaveAttribute("href", "/?page=3");
  });

  it("trashes the note and returns to the board", async () => {
    render(NoteDetail, { note, boardPage: 1 });
    await page.getByRole("button", { name: "Move to trash" }).click();
    expect(mocks.setTrashed).toHaveBeenCalledWith("n1", true);
    await vi.waitFor(() => expect(mocks.goto).toHaveBeenCalledWith("/"));
  });

  it("trashes with Delete and goes back with Escape", async () => {
    render(NoteDetail, { note, boardPage: 1 });
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    expect(mocks.goto).toHaveBeenCalledWith("/");
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "Delete", cancelable: true }));
    expect(mocks.setTrashed).toHaveBeenCalledWith("n1", true);
  });
});
