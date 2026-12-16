import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import "../../app.css";
import SearchBox from "./SearchBox.svelte";

const input = () => page.getByRole("searchbox", { name: "Search" });

describe("SearchBox", () => {
  it("lists search actions in the registry", async () => {
    const screen = await render(SearchBox, { navigate: vi.fn<(href: string) => unknown>() });
    expect(registry.find("search.focus")?.keys).toEqual(["/"]);
    expect(registry.find("search.clear")?.keys).toEqual(["Escape"]);
    screen.unmount();
  });

  it("focuses on / without typing a slash", async () => {
    await render(SearchBox, { navigate: vi.fn<(href: string) => unknown>() });
    expect(registry.dispatch("/")).toBe(true);
    await expect.element(input()).toHaveFocus();
    await expect.element(input()).toHaveValue("");
  });

  it("shows the query on first render and follows later changes", async () => {
    const screen = await render(SearchBox, {
      query: "cats",
      navigate: vi.fn<(href: string) => unknown>(),
    });
    await expect.element(input()).toHaveValue("cats");
    await screen.rerender({ query: "dogs" });
    await expect.element(input()).toHaveValue("dogs");
  });

  it("navigates to the query on submit, and home when blank", async () => {
    const navigate = vi.fn<(href: string) => unknown>();
    await render(SearchBox, { navigate });
    await input().fill("red shoes");
    await userEvent.keyboard("{Enter}");
    expect(navigate).toHaveBeenLastCalledWith("/?q=red+shoes");
    await input().fill("  ");
    await userEvent.keyboard("{Enter}");
    expect(navigate).toHaveBeenLastCalledWith("/");
  });

  it("shows the current query and clears it with Escape", async () => {
    const navigate = vi.fn<(href: string) => unknown>();
    await render(SearchBox, { query: "cats", navigate });
    await expect.element(input()).toHaveValue("cats");
    await input().click();
    expect(registry.dispatch("Escape", false, true)).toBe(true);
    await expect.element(input()).toHaveValue("");
    await expect.element(input()).not.toHaveFocus();
    expect(navigate).toHaveBeenCalledWith("/");
  });
});
