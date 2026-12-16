import { page, userEvent } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { createRawSnippet } from "svelte";
import Layout from "./+layout.svelte";

describe("root layout", () => {
  it("renders the header and its children", async () => {
    const children = createRawSnippet(() => ({ render: () => "<p>child content</p>" }));
    render(Layout, { props: { children, data: { signedIn: false, theme: "device" as const } } });
    await expect.element(page.getByRole("banner")).toBeVisible();
    await expect.element(page.getByText("child content")).toBeVisible();
  });

  it("opens the shortcut help with ?", async () => {
    render(Layout, {
      props: {
        data: { signedIn: false, theme: "device" as const },
        children: createRawSnippet(() => ({ render: () => "<p>layout child</p>" })),
      },
    });
    await page.getByText("layout child").click();
    await userEvent.keyboard("?");
    await expect.element(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  });
});
