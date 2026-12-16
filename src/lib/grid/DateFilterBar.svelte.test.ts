import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import DateFilterBar from "./DateFilterBar.svelte";

const now = new Date("2026-03-10T12:00:00Z");

function setup(query = "") {
  const onchange = vi.fn<(href: string) => void>();
  render(DateFilterBar, { query, onchange, now, tz: -300 });
  return onchange;
}

const openPanel = () => page.getByRole("button", { name: /^Dates/ }).click();

const press = (key: string) =>
  handleKeydown(
    registry,
    new KeyboardEvent("keydown", { key, shiftKey: key !== key.toLowerCase(), cancelable: true }),
  );

afterEach(() => vi.restoreAllMocks());

describe("DateFilterBar", () => {
  it("collapses the controls behind a toggle on narrow screens", async () => {
    setup();
    const toggle = page.getByRole("button", { name: /^Dates/ });
    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await expect.element(toggle).toHaveAttribute("aria-expanded", "true");
    await expect.element(page.getByLabelText("From")).toBeVisible();
  });

  it("shows no chip without a range", async () => {
    setup();
    await expect
      .element(page.getByRole("button", { name: "Clear date filter" }))
      .not.toBeInTheDocument();
  });

  it("fills presets in the viewer's local day", async () => {
    const onchange = setup();
    await openPanel();
    await page.getByRole("button", { name: "Last 7 days" }).click();
    expect(onchange).toHaveBeenCalledWith("/?from=2026-03-04&to=2026-03-10&tz=-300");
    await page.getByRole("button", { name: "Today" }).click();
    expect(onchange).toHaveBeenLastCalledWith("/?from=2026-03-10&to=2026-03-10&tz=-300");
  });

  it("changes the field and keeps the range", async () => {
    const onchange = setup("from=2026-03-01&tz=-300");
    await openPanel();
    await page.getByLabelText("Date field").selectOptions("changed");
    expect(onchange).toHaveBeenCalledWith("/?field=changed&from=2026-03-01&tz=-300");
  });

  it("sets from and to with the date inputs", async () => {
    const onchange = setup();
    await openPanel();
    await page.getByLabelText("From").fill("2026-02-01");
    expect(onchange).toHaveBeenCalledWith("/?from=2026-02-01&tz=-300");
  });

  it("shows a removable chip that clears the range but keeps the sort", async () => {
    const onchange = setup("field=taken&sort=oldest&from=2026-03-01&to=2026-03-05&tz=-300");
    await expect.element(page.getByText(/Taken 2026-03-01 to 2026-03-05/)).toBeInTheDocument();
    await page.getByRole("button", { name: "Clear date filter" }).click();
    expect(onchange).toHaveBeenCalledWith("/?field=taken&sort=oldest");
  });

  it("toggles the sort direction", async () => {
    const onchange = setup();
    await openPanel();
    await page.getByRole("button", { name: "Newest first" }).click();
    expect(onchange).toHaveBeenCalledWith("/?sort=oldest");
  });

  it("registers sort and clear actions on the keyboard", async () => {
    const onchange = setup("from=2026-03-01&tz=-300");
    expect(registry.list().map((a) => a.label)).toEqual(
      expect.arrayContaining(["Sort newest first", "Sort oldest first", "Clear date filter"]),
    );
    press(">");
    expect(onchange).toHaveBeenLastCalledWith("/?sort=oldest&from=2026-03-01&tz=-300");
    press("X");
    expect(onchange).toHaveBeenLastCalledWith("/?sort=oldest");
  });

  it("builds on pending changes made before the page data catches up", async () => {
    const onchange = setup();
    await openPanel();
    await page.getByLabelText("From").fill("2026-02-01");
    await page.getByLabelText("To").fill("2026-02-05");
    expect(onchange).toHaveBeenLastCalledWith("/?from=2026-02-01&to=2026-02-05&tz=-300");
  });

  it("keeps unrelated params such as the tag filter", async () => {
    const onchange = setup("tag=memes");
    await openPanel();
    await page.getByRole("button", { name: "Today" }).click();
    expect(onchange).toHaveBeenCalledWith("/?from=2026-03-10&to=2026-03-10&tz=-300&tag=memes");
  });

  it("ignores junk date params when showing the chip", async () => {
    setup("field=nope&from=bad");
    await expect.element(page.getByRole("status")).not.toBeInTheDocument();
  });

  it("only offers the clear action while a range is set", async () => {
    setup();
    expect(registry.list().map((a) => a.id)).not.toContain("board.clear-date-filter");
  });
});
