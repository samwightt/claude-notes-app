import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import type { HistoryEvent } from "#lib/item-events.js";
import ItemHistory from "./ItemHistory.svelte";

const event = (overrides: Partial<HistoryEvent>): HistoryEvent => ({
  id: "1",
  kind: "uploaded",
  source: "user",
  message: null,
  createdAt: new Date("2026-12-01T12:00:00Z"),
  ...overrides,
});

describe("ItemHistory", () => {
  it("lists events in the order given with their source", async () => {
    render(ItemHistory, {
      props: {
        events: [
          event({ id: "1", kind: "uploaded", source: "user" }),
          event({ id: "2", kind: "thumbnail_made", source: "generate-thumbnail" }),
        ],
      },
    });
    await expect.element(page.getByRole("listitem").nth(1)).toBeVisible();
    const labels = [...document.querySelectorAll("li")].map((li) => li.textContent ?? "");
    expect(labels[0]).toContain("Uploaded");
    expect(labels[0]).toContain("You");
    expect(labels[1]).toContain("Thumbnail made");
    expect(labels[1]).toContain("generate-thumbnail");
  });

  it("shows the error message of a failure", async () => {
    render(ItemHistory, {
      props: {
        events: [
          event({ kind: "ocr_failed", source: "recognize-text", message: "engine unreachable" }),
        ],
      },
    });
    await expect.element(page.getByText("Text recognition failed")).toBeVisible();
    await expect.element(page.getByText("engine unreachable")).toBeVisible();
  });

  it("says so when nothing was recorded", async () => {
    render(ItemHistory, { props: { events: [] } });
    await expect.element(page.getByText("Nothing recorded yet.")).toBeVisible();
    await expect.element(page.getByRole("listitem")).not.toBeInTheDocument();
  });
});
