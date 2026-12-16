import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import JobStatus from "./JobStatus.svelte";

const counts = [
  {
    task: "generate-thumbnail",
    label: "Thumbnails",
    queued: 2,
    running: 1,
    failed: 3,
    exhausted: 4,
  },
  {
    task: "recognize-text",
    label: "Text recognition",
    queued: 0,
    running: 0,
    failed: 0,
    exhausted: 0,
  },
];
const runs = [
  {
    task: "sweep-thumbnails",
    label: "Thumbnail repair",
    ranAt: "2026-12-16T10:00:00.000Z",
    ok: true,
    summary: "1 re-enqueued of 4 checked",
    error: null,
  },
  {
    task: "sweep-ocr",
    label: "OCR sweep",
    ranAt: "2026-12-16T10:00:00.000Z",
    ok: false,
    summary: null,
    error: "storage down",
  },
  { task: "purge-trash", label: "Trash purge", ranAt: null, ok: null, summary: null, error: null },
];
const failures = [
  {
    itemId: "i1",
    kind: "thumbnail" as const,
    name: "cat.png",
    error: "corrupt image",
    at: "2026-12-15T10:00:00.000Z",
  },
  {
    itemId: "l1",
    kind: "link" as const,
    name: "https://example.com/",
    error: "HTTP 500",
    at: null,
  },
];

describe("JobStatus", () => {
  it("shows counts per task", async () => {
    render(JobStatus, { counts, runs, failures: [] });
    const row = page.getByRole("row", { name: /Thumbnails/ });
    expect(row.element().textContent).toMatch(/^Thumbnails2134$/);
  });

  it("says the worker has not started instead of showing the counts table", async () => {
    render(JobStatus, { counts, runs, failures: [], workerStarted: false });
    await expect
      .element(
        page.getByText("The background worker has not started yet, so job counts are unavailable."),
      )
      .toBeVisible();
    await expect.element(page.getByRole("row", { name: /Thumbnails/ })).not.toBeInTheDocument();
  });

  it("shows each sweep's last run and outcome", async () => {
    render(JobStatus, { counts, runs, failures: [] });
    await expect.element(page.getByText("1 re-enqueued of 4 checked")).toBeVisible();
    await expect.element(page.getByText("Failed: storage down")).toBeVisible();
    expect(page.getByRole("row", { name: /Trash purge/ }).element().textContent).toMatch(/Never/);
    await expect.element(page.getByText("Not run yet")).toBeVisible();
  });

  it("lists failed items with their error and a retry form per item", async () => {
    render(JobStatus, { counts, runs, failures });
    await expect
      .element(page.getByRole("link", { name: "cat.png" }))
      .toHaveAttribute("href", "/items/i1");
    await expect.element(page.getByText("corrupt image")).toBeVisible();
    await expect.element(page.getByText("HTTP 500")).toBeVisible();
    await expect
      .element(page.getByRole("link", { name: "https://example.com/" }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("button", { name: "Retry", exact: true }).first())
      .toBeVisible();
    await expect.element(page.getByRole("button", { name: "Retry all failed" })).toBeVisible();
    const form = page
      .getByRole("button", { name: "Retry", exact: true })
      .first()
      .element()
      .closest("form")!;
    expect(form.getAttribute("action")).toBe("?/retry");
    expect((form.querySelector("[name=kind]") as HTMLInputElement).value).toBe("thumbnail");
  });

  it("says when nothing failed and reports a retry", async () => {
    render(JobStatus, { counts, runs, failures: [], retried: 2 });
    await expect.element(page.getByText("No failed items.")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Retry all failed" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("status")).toHaveTextContent("Queued 2 items for retry.");
  });
});
