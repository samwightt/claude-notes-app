import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import Page from "./+page.svelte";

describe("invites page", () => {
  it("shows the new link in a shared-style field", async () => {
    render(Page, {
      props: {
        form: { link: "https://example.test/invite/abc", expiresAt: "2026-12-23T00:00:00Z" },
      },
    });
    await expect.element(page.getByRole("textbox")).toHaveClass("block-input");
    await expect.element(page.getByRole("textbox")).toHaveValue("https://example.test/invite/abc");
  });
});
