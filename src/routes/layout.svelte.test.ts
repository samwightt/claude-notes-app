import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { createRawSnippet } from "svelte";
import Layout from "./+layout.svelte";

describe("root layout", () => {
  afterEach(() => page.viewport(414, 896));

  it("renders the header and its children when signed in", async () => {
    const children = createRawSnippet(() => ({ render: () => "<p>child content</p>" }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: true, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    await expect.element(page.getByRole("banner")).toBeVisible();
    await expect.element(page.getByText("child content")).toBeVisible();
  });

  it("shows no header when signed out so the auth card carries the only brand", async () => {
    const children = createRawSnippet(() => ({ render: () => "<p>child content</p>" }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    await expect.element(page.getByText("child content")).toBeVisible();
    await expect.element(page.getByRole("banner")).not.toBeInTheDocument();
  });

  it("opens the shortcut help with ?", async () => {
    render(Layout, {
      props: {
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
        children: createRawSnippet(() => ({ render: () => "<p>layout child</p>" })),
      },
    });
    await page.getByText("layout child").click();
    await userEvent.keyboard("?");
    await expect.element(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  });

  it("applies the user's shortcut overrides to the help", async () => {
    render(Layout, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: { "shortcuts.toggle": ["F1"] },
        },
        children: createRawSnippet(() => ({ render: () => "<p>layout child</p>" })),
      },
    });
    await page.getByText("layout child").click();
    await userEvent.keyboard("?");
    await expect
      .element(page.getByRole("dialog", { name: "Keyboard shortcuts" }))
      .not.toBeInTheDocument();
    await userEvent.keyboard("{F1}");
    await expect.element(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeVisible();
  });

  it("keeps text pages at the narrow page width", async () => {
    await page.viewport(1920, 800);
    const children = createRawSnippet(() => ({ render: () => "<p>text page</p>" }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    expect(getComputedStyle(document.querySelector("main")!).maxWidth).toBe("720px");
  });

  it("lets wide pages use the wide page width", async () => {
    await page.viewport(1920, 800);
    const children = createRawSnippet(() => ({
      render: () => "<section data-wide>board</section>",
    }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    expect(getComputedStyle(document.querySelector("main")!).maxWidth).toBe("1800px");
  });

  it("leaves room at the bottom for the upload toast", async () => {
    const children = createRawSnippet(() => ({ render: () => "<p>tiles</p>" }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    const main = document.querySelector("main")!;
    const before = parseFloat(getComputedStyle(main).paddingBottom);
    document.documentElement.style.setProperty("--toast-clearance", "120px");
    try {
      expect(parseFloat(getComputedStyle(main).paddingBottom)).toBe(before + 120);
    } finally {
      document.documentElement.style.removeProperty("--toast-clearance");
    }
  });

  it("centers auth and error pages in the viewport", async () => {
    await page.viewport(1920, 800);
    const children = createRawSnippet(() => ({
      render: () => "<section data-centered>login</section>",
    }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: false, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    const main = document.querySelector("main")!;
    expect(getComputedStyle(main).maxWidth).toBe("1800px");
    expect(getComputedStyle(main).marginLeft).not.toBe("0px");
  });

  it("left-aligns narrow pages", async () => {
    await page.viewport(1920, 800);
    const children = createRawSnippet(() => ({ render: () => "<p>settings</p>" }));
    render(Layout, {
      props: {
        children,
        data: { signedIn: true, account: null, theme: "device" as const, shortcuts: {} },
      },
    });
    expect(getComputedStyle(document.querySelector("main")!).marginLeft).toBe("0px");
  });
});
