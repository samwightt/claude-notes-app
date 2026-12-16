import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import LinkList from "./LinkList.svelte";

describe("LinkList", () => {
  it("shows each link with its fetch state", async () => {
    render(LinkList, {
      links: [
        { id: "1", url: "https://a.example/", title: "a.example", status: "pending" },
        { id: "2", url: "https://b.example/", title: "B page", status: "failed" },
        { id: "3", url: "https://c.example/", title: "C page", status: "ready" },
      ],
    });
    await expect
      .element(page.getByRole("link", { name: "a.example" }))
      .toHaveAttribute("href", "https://a.example/");
    await expect.element(page.getByText("Fetching…")).toBeVisible();
    await expect.element(page.getByText("Preview unavailable")).toBeVisible();
    await expect.element(page.getByRole("link", { name: "C page" })).toBeVisible();
  });

  it("renders nothing without links", async () => {
    render(LinkList, { links: [] });
    await expect.element(page.getByRole("list")).not.toBeInTheDocument();
  });
});
