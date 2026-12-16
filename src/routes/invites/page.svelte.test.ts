import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Page from "./+page.svelte";

const link = "https://example.test/invite/abc";

describe("invites page", () => {
  it("offers to create a link and shows nothing else before one exists", async () => {
    render(Page, { props: { form: null } });
    await expect.element(page.getByRole("button", { name: "Create invite link" })).toBeVisible();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    await expect.element(page.getByText(/not shown again/)).not.toBeInTheDocument();
  });

  it("shows the link and the not-shown-again note once the action returns it", async () => {
    render(Page, { props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" } } });
    await expect.element(page.getByText(/not shown again/)).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveClass("block-input");
    await expect.element(page.getByRole("textbox")).toHaveValue(link);
  });

  it("makes the link read-only", async () => {
    render(Page, { props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" } } });
    await expect.element(page.getByRole("textbox")).toHaveAttribute("readonly");
  });

  it("selects the whole link when focused", async () => {
    render(Page, { props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" } } });
    const input = page.getByRole("textbox").element() as HTMLInputElement;
    input.focus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(link.length);
  });
});
