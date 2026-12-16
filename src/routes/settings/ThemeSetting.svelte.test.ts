import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import AppHeader from "#lib/layout/AppHeader.svelte";
import ThemeSetting from "./ThemeSetting.svelte";
import "../../app.css";
import { emulatePointer, touchTarget } from "../../test/pointer";

const data = (theme: string) =>
  ({
    id: "t",
    valid: true,
    posted: false,
    errors: {},
    data: { theme },
  }) as never;

const submissions: string[] = [];
const intercept = (event: Event) => {
  event.preventDefault();
  event.stopPropagation();
  submissions.push(new FormData(event.target as HTMLFormElement).get("theme") as string);
};

describe("ThemeSetting", () => {
  beforeEach(() => {
    submissions.length = 0;
    window.addEventListener("submit", intercept, true);
  });
  afterEach(() => {
    window.removeEventListener("submit", intercept, true);
    return emulatePointer("fine");
  });

  it("shows the three options with the saved one selected", async () => {
    render(ThemeSetting, { data: data("light"), apply: vi.fn<(theme: string) => void>() });
    await expect.element(page.getByRole("radio", { name: "Light" })).toBeChecked();
    await expect.element(page.getByRole("radio", { name: "Device" })).not.toBeChecked();
    await expect.element(page.getByRole("radio", { name: "Dark" })).toBeVisible();
  });

  it("applies the theme immediately when an option is chosen", async () => {
    const apply = vi.fn<(theme: string) => void>();
    render(ThemeSetting, { data: data("device"), apply });
    await page.getByRole("radio", { name: "Dark" }).click();
    expect(apply).toHaveBeenCalledWith("dark");
    expect(submissions).toEqual(["dark"]);
  });

  it("can be operated from the keyboard", async () => {
    const apply = vi.fn<(theme: string) => void>();
    render(ThemeSetting, { data: data("device"), apply });
    page.getByRole("radio", { name: "Device" }).element().focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(apply).toHaveBeenCalledWith("light");
  });

  it("registers a labelled action that cycles the theme", async () => {
    const apply = vi.fn<(theme: string) => void>();
    render(ThemeSetting, { data: data("device"), apply });
    expect(registry.list().map((a) => a.id)).toContain("settings.theme.cycle");
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "t" }));
    expect(apply).toHaveBeenCalledWith("light");
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "t" }));
    expect(apply).toHaveBeenLastCalledWith("dark");
  });

  it("does not share a shortcut with the global navigation", async () => {
    render(AppHeader, { signedIn: true });
    render(ThemeSetting, { data: data("device") });
    expect(registry.collisions()).toEqual([]);
  });

  it("sizes theme options and header links for touch with a coarse pointer", async () => {
    await emulatePointer("coarse");
    render(AppHeader, { signedIn: true });
    render(ThemeSetting, { data: data("dark"), apply: vi.fn<(theme: string) => void>() });
    const option = page.getByLabelText("Light").element().closest("label")!;
    const link = page.getByRole("link", { name: "Settings" }).element();
    expect(option.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
    expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(touchTarget());
    await emulatePointer("fine");
    expect(link.getBoundingClientRect().height).toBeLessThan(touchTarget());
  });
});
