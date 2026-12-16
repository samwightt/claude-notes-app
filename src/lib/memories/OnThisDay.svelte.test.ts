import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import type { BoardItem } from "#lib/grid/board-item.js";
import OnThisDay from "./OnThisDay.svelte";

const note = (id: string, name: string): BoardItem => ({ id, kind: "note", name, excerpt: name });
const fieldHref = (field: string) => `?tz=0&field=${field}`;

describe("OnThisDay", () => {
  it("groups items under their year headings and links each to its item", async () => {
    render(OnThisDay, {
      groups: [
        { yearsAgo: 1, label: "1 year ago", items: [note("a", "Lunch notes")] },
        { yearsAgo: 3, label: "3 years ago", items: [note("b", "Trip plan")] },
      ],
      field: "uploaded",
      fieldHref,
    });
    await expect.element(page.getByRole("heading", { name: "1 year ago" })).toBeVisible();
    await expect.element(page.getByRole("heading", { name: "3 years ago" })).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "Trip plan" }).first())
      .toHaveAttribute("href", "/items/b");
  });

  it("says so when there is nothing from earlier years", async () => {
    render(OnThisDay, { groups: [], field: "uploaded", fieldHref });
    await expect
      .element(page.getByText("Nothing saved on this day in earlier years."))
      .toBeVisible();
  });

  it("marks the active date field and links to the other one", async () => {
    render(OnThisDay, { groups: [], field: "taken", fieldHref });
    await expect
      .element(page.getByRole("link", { name: "Taken" }))
      .toHaveAttribute("aria-current", "true");
    await expect
      .element(page.getByRole("link", { name: "Saved" }))
      .toHaveAttribute("href", "?tz=0&field=uploaded");
  });
});
