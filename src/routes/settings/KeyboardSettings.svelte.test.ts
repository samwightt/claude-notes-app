import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import type { KnownAction } from "#lib/actions/overrides.js";
import KeyboardSettings from "./KeyboardSettings.svelte";
import "../../app.css";

vi.mock("$app/forms", () => ({
  enhance: (form: HTMLFormElement) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const data = new FormData(form);
      submitted.push({
        action: form.getAttribute("action") ?? "",
        actionId: String(data.get("actionId") ?? ""),
        keys: data.getAll("keys").map(String),
      });
    });
  },
}));

const submitted: { action: string; actionId: string; keys: string[] }[] = [];

const known: KnownAction[] = [
  { id: "detail.newer", label: "Newer image", keys: ["ArrowLeft", "h"], layer: "page" },
  { id: "detail.back", label: "Back to the board", keys: ["Escape"], layer: "page" },
  { id: "detail.trash", label: "Move image to trash", keys: ["Delete"], layer: "page" },
  { id: "account.sign-out", label: "Sign out", keys: [], layer: "page" },
  { id: "filmstrip.next", label: "Next in filmstrip", keys: ["ArrowRight", "l"], layer: "form" },
];

function press(key: string) {
  window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

const expand = (scope: string) => page.getByText(new RegExp(`^${scope}\\s*\\d+$`)).click();

async function renderIt(overrides: Record<string, string[]> = {}) {
  submitted.length = 0;
  return render(KeyboardSettings, { overrides, known: () => known });
}

describe("keyboard settings", () => {
  it("lists every known action with its effective keys", async () => {
    await renderIt({ "detail.back": ["b"] });
    await expect.element(page.getByText("Newer image")).toBeVisible();
    await expect.element(page.getByText("←")).toBeVisible();
    await expect.element(page.getByText("Esc")).not.toBeInTheDocument();
    await expect.element(page.getByText("b", { exact: true })).toBeVisible();
  });

  it("groups board and group actions under their own scopes instead of General", async () => {
    submitted.length = 0;
    render(KeyboardSettings, { overrides: {} });
    for (const scope of ["Board", "Groups"]) await expand(scope);
    await expect.element(page.getByText("Edit the group")).toBeVisible();
    await expect.element(page.getByText("Sort oldest first")).toBeVisible();
    await expect.element(page.getByText(/^General\s*\d+$/)).not.toBeInTheDocument();
  });

  it("lists the whole action catalog on a fresh load, not just visited pages", async () => {
    submitted.length = 0;
    render(KeyboardSettings, { overrides: {} });
    for (const scope of ["Image", "Trash", "Invites"]) await expand(scope);
    await expect.element(page.getByText("Move item to trash")).toBeVisible();
    await expect.element(page.getByText("Restore the most recently trashed item")).toBeVisible();
    await expect.element(page.getByText("Revoke selected invite")).toBeVisible();
  });

  it("saves the pressed key with its vim partner for an arrow pair", async () => {
    await renderIt();
    await expand("Image");
    await page.getByRole("button", { name: "Change shortcut for Newer image" }).click();
    await expect
      .element(page.getByTestId("recording-status"))
      .toHaveTextContent("Press the new key, or Escape to cancel.");
    press("ArrowUp");
    await vi.waitFor(() =>
      expect(submitted).toEqual([
        { action: "?/shortcut", actionId: "detail.newer", keys: ["ArrowUp", "k"] },
      ]),
    );
  });

  it("refuses a key that another action in the same scope uses, with a message", async () => {
    await renderIt();
    await expand("Image");
    await page.getByRole("button", { name: "Change shortcut for Move image to trash" }).click();
    press("h");
    await expect
      .element(page.getByRole("alert"))
      .toHaveTextContent(
        'h / ← is already used by "Newer image". Choose another key or rebind that action first.',
      );
    expect(submitted).toEqual([]);
  });

  it("allows a key that only another scope uses", async () => {
    await renderIt();
    await expand("Image");
    await page.getByRole("button", { name: "Change shortcut for Move image to trash" }).click();
    press("l");
    await vi.waitFor(() => expect(submitted).toHaveLength(1));
  });

  it("cancels recording on Escape without saving", async () => {
    await renderIt();
    await expand("Image");
    await page.getByRole("button", { name: "Change shortcut for Newer image" }).click();
    press("Escape");
    await expect.element(page.getByTestId("recording-status")).toHaveTextContent("");
    expect(submitted).toEqual([]);
  });

  it("cancels recording on Tab and on a click elsewhere", async () => {
    await renderIt();
    await expand("Image");
    const change = page.getByRole("button", { name: "Change shortcut for Newer image" });
    await change.click();
    press("Tab");
    await expect.element(change).toHaveAttribute("aria-pressed", "false");
    await change.click();
    await expect.element(change).toHaveAttribute("aria-pressed", "true");
    await page.getByText(/Choose Change/).click();
    await expect.element(change).toHaveAttribute("aria-pressed", "false");
    expect(submitted).toEqual([]);
  });

  it("resets one action, only when it is overridden, and resets all", async () => {
    await renderIt({ "detail.back": ["b"] });
    await expect
      .element(page.getByRole("button", { name: "Reset shortcut for Newer image" }))
      .toBeDisabled();
    await page.getByRole("button", { name: "Reset shortcut for Back to the board" }).click();
    await vi.waitFor(() =>
      expect(submitted).toEqual([{ action: "?/shortcut", actionId: "detail.back", keys: [] }]),
    );
    await page.getByRole("button", { name: "Reset all shortcuts" }).click();
    await vi.waitFor(() => expect(submitted.at(-1)?.action).toBe("?/shortcutsReset"));
  });

  it("disables Reset all when nothing is overridden", async () => {
    await renderIt();
    await expect.element(page.getByRole("button", { name: "Reset all shortcuts" })).toBeDisabled();
  });

  describe("grouping", () => {
    it("collapses every group by default and lists the actions once expanded", async () => {
      await renderIt();
      await expect.element(page.getByText("Newer image")).not.toBeVisible();
      await expand("Image");
      await expect.element(page.getByText("Newer image")).toBeVisible();
      await expect.element(page.getByText("Next in filmstrip")).not.toBeVisible();
    });

    it("opens the groups that hold a custom shortcut", async () => {
      await renderIt({ "filmstrip.next": ["n"] });
      await expect.element(page.getByText("Next in filmstrip")).toBeVisible();
      await expect.element(page.getByText("Newer image")).not.toBeVisible();
    });

    it("hides actions that only close something with Escape unless remapped", async () => {
      await renderIt();
      await expand("Image");
      await expect.element(page.getByText("Back to the board")).not.toBeInTheDocument();
    });

    it("counts only the visible actions in each group heading", async () => {
      await renderIt();
      const summary = document.querySelector("summary")!;
      expect(summary.textContent).toContain("Account");
      expect(summary.textContent).toContain("1");
    });

    it("keeps Change and Reset on one line on a phone", async () => {
      await page.viewport(390, 844);
      await renderIt();
      await expand("Image");
      const change = page.getByRole("button", { name: "Change shortcut for Newer image" });
      const reset = page.getByRole("button", { name: "Reset shortcut for Newer image" });
      const a = change.element().getBoundingClientRect();
      const b = reset.element().getBoundingClientRect();
      expect(Math.abs(a.top - b.top)).toBeLessThan(2);
      expect(b.right).toBeLessThanOrEqual(window.innerWidth);
      await page.viewport(414, 896);
    });
  });
});
