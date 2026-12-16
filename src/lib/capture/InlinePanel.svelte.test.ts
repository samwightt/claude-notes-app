import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { createRawSnippet } from "svelte";
import InlinePanel from "./InlinePanel.svelte";

const field = createRawSnippet(() => ({ render: () => `<input name="x" />` }));

function setup(props: Partial<Parameters<typeof render<typeof InlinePanel>>[1]> = {}) {
  const oncancel = vi.fn<() => void>();
  const onsubmit = vi.fn<(event: SubmitEvent) => void>((event) => event.preventDefault());
  render(InlinePanel, {
    ariaLabel: "Capture",
    label: "Thing",
    saveLabel: "Save thing",
    oncancel,
    onsubmit,
    children: field,
    ...props,
  } as never);
  return { oncancel, onsubmit };
}

describe("InlinePanel", () => {
  it("labels the field and puts Cancel before Save", async () => {
    setup();
    await expect.element(page.getByRole("form", { name: "Capture" })).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: "Thing" })).toBeVisible();
    const buttons = page.getByRole("button").elements();
    expect(buttons.map((b) => b.textContent?.trim())).toEqual(["Cancel", "Save thing"]);
  });

  it("submits with Enter and cancels from the button", async () => {
    const { oncancel, onsubmit } = setup();
    await userEvent.fill(page.getByRole("textbox", { name: "Thing" }), "hi");
    await userEvent.keyboard("{Enter}");
    expect(onsubmit).toHaveBeenCalledOnce();
    await page.getByRole("button", { name: "Cancel" }).click();
    expect(oncancel).toHaveBeenCalledOnce();
  });

  it("disables Save while busy or when it cannot save", async () => {
    setup({ canSave: false });
    await expect.element(page.getByRole("button", { name: "Save thing" })).toBeDisabled();
  });

  it("shows an error as an alert", async () => {
    setup({ error: "Nope", errorId: "e" });
    await expect.element(page.getByRole("alert")).toHaveTextContent("Nope");
  });

  it("hands the form to an attachment and cleans up", async () => {
    const cleanup = vi.fn<() => void>();
    const attach = vi.fn<(el: HTMLFormElement) => () => void>(() => cleanup);
    const { unmount } = await render(InlinePanel, {
      ariaLabel: "Capture",
      label: "Thing",
      saveLabel: "Save thing",
      oncancel: () => {},
      children: field,
      attach,
    } as never);
    expect(attach).toHaveBeenCalledOnce();
    expect(attach.mock.calls[0]![0].tagName).toBe("FORM");
    unmount();
    expect(cleanup).toHaveBeenCalledOnce();
  });
});
