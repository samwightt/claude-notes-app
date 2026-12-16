import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { createRawSnippet } from "svelte";
import { render } from "vitest-browser-svelte";
import AuthShell from "./AuthShell.svelte";

const text = (value: string) => createRawSnippet(() => ({ render: () => `<p>${value}</p>` }));

describe("AuthShell", () => {
  it("renders the brand, title, lead, content and footer", async () => {
    render(AuthShell, {
      title: "Log in",
      lead: "A lead line",
      children: text("body content"),
      footer: text("footer content"),
    });
    await expect.element(page.getByRole("heading", { name: "Log in" })).toBeVisible();
    await expect.element(page.getByText("Magpie")).toBeVisible();
    await expect.element(page.getByText("A lead line")).toBeVisible();
    await expect.element(page.getByText("body content")).toBeVisible();
    await expect.element(page.getByText("footer content")).toBeVisible();
  });

  it("omits the lead and footer when not given", async () => {
    await render(AuthShell, { title: "Closed", children: text("only body") });
    await expect.element(page.getByText("only body")).toBeVisible();
    await expect.element(page.getByText("A lead line")).not.toBeInTheDocument();
    await expect.element(page.getByText("footer content")).not.toBeInTheDocument();
  });

  it("stretches fields and buttons slotted into the body", async () => {
    render(AuthShell, {
      title: "Log in",
      children: createRawSnippet(() => ({
        render: () => "<div><label>Name<input /></label><button>Go</button></div>",
      })),
    });
    const body = page.getByText("Name").element().closest(".panel-body")!.getBoundingClientRect();
    const input = page.getByRole("textbox").element().getBoundingClientRect();
    const button = page.getByRole("button", { name: "Go" }).element().getBoundingClientRect();
    expect(input.width).toBeGreaterThan(body.width * 0.8);
    expect(button.width).toBeGreaterThan(body.width * 0.8);
  });
});
