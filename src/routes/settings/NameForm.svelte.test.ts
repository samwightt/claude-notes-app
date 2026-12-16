import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import NameForm from "./NameForm.svelte";

describe("NameForm", () => {
  it("uses the shared block-input style on the name input", async () => {
    render(NameForm, {
      label: "Name",
      submitLabel: "Save",
      onsubmit: vi.fn<(name: string) => void>(),
      oncancel: vi.fn<() => void>(),
    });
    await expect.element(page.getByRole("textbox", { name: "Name" })).toHaveClass("block-input");
  });

  it("gives its buttons the shared touch target style", async () => {
    render(NameForm, {
      label: "Name",
      submitLabel: "Save",
      onsubmit: vi.fn<(name: string) => void>(),
      oncancel: vi.fn<() => void>(),
    });
    await expect.element(page.getByRole("button", { name: "Save" })).toHaveClass("touch");
    await expect.element(page.getByRole("button", { name: "Cancel" })).toHaveClass("touch");
  });
});
