import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../app.css";
import type { PasskeyClient } from "#lib/passkeys.js";
import Page from "./+page.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string, options?: unknown) => Promise<void>>(),
}));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));

const add = vi.fn<PasskeyClient["add"]>();
beforeEach(() => {
  mocks.goto.mockReset().mockResolvedValue();
  add.mockReset().mockResolvedValue({});
});

describe("add-device page", () => {
  it("registers a passkey under the given name and goes to the board", async () => {
    render(Page, { client: { add } });
    await page.getByLabelText("Passkey name").fill("Sam's phone");
    await page.getByRole("button", { name: "Create passkey" }).click();
    expect(add).toHaveBeenCalledWith("Sam's phone");
    expect(mocks.goto).toHaveBeenCalledWith("/", { invalidateAll: true });
  });

  it("defaults the name and falls back when it is cleared", async () => {
    render(Page, { client: { add } });
    await expect.element(page.getByLabelText("Passkey name")).toHaveValue("This device");
    await page.getByLabelText("Passkey name").fill("  ");
    await page.getByRole("button", { name: "Create passkey" }).click();
    expect(add).toHaveBeenCalledWith("This device");
  });

  it("shows an error and stays when the passkey could not be created", async () => {
    add.mockResolvedValue({ error: { message: "Cancelled" } });
    render(Page, { client: { add } });
    await page.getByRole("button", { name: "Create passkey" }).click();
    await expect.element(page.getByRole("alert").getByText("Cancelled")).toBeVisible();
    expect(mocks.goto).not.toHaveBeenCalled();
  });

  it("lets the user skip", async () => {
    render(Page, { client: { add } });
    await expect
      .element(page.getByRole("link", { name: "Skip for now" }))
      .toHaveAttribute("href", "/");
  });
});
