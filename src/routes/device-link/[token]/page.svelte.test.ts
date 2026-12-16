import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import "../../../app.css";
import type { DeviceLinkClient } from "#lib/auth-client.js";
import Page from "./+page.svelte";

const mocks = vi.hoisted(() => ({
  goto: vi.fn<(href: string, options?: unknown) => Promise<void>>(),
}));
vi.mock("$app/navigation", () => ({ goto: mocks.goto }));

const redeem = vi.fn<DeviceLinkClient["redeem"]>();
beforeEach(() => {
  mocks.goto.mockReset().mockResolvedValue();
  redeem.mockReset().mockResolvedValue({});
});

describe("device link page", () => {
  it("signs in and sends the device to the add-passkey screen", async () => {
    render(Page, { data: { token: "t".repeat(43), usable: true }, client: { redeem } });
    await page.getByRole("button", { name: "Sign in on this device" }).click();
    expect(redeem).toHaveBeenCalledWith("t".repeat(43));
    expect(mocks.goto).toHaveBeenCalledWith("/add-device", { invalidateAll: true });
  });

  it("shows the server's message when the sign-in fails and stays put", async () => {
    redeem.mockResolvedValue({ error: { message: "This link is invalid or has expired." } });
    render(Page, { data: { token: "t".repeat(43), usable: true }, client: { redeem } });
    await page.getByRole("button", { name: "Sign in on this device" }).click();
    await expect.element(page.getByRole("alert").getByText(/invalid or has expired/)).toBeVisible();
    expect(mocks.goto).not.toHaveBeenCalled();
    await expect
      .element(page.getByRole("button", { name: "Sign in on this device" }))
      .toBeEnabled();
  });

  it("handles a thrown request as a generic failure", async () => {
    redeem.mockRejectedValue(new Error("offline"));
    render(Page, { data: { token: "t".repeat(43), usable: true }, client: { redeem } });
    await page.getByRole("button", { name: "Sign in on this device" }).click();
    await expect.element(page.getByRole("alert")).toBeVisible();
  });

  it("explains an unusable link without offering to sign in", async () => {
    render(Page, { data: { token: "x", usable: false }, client: { redeem } });
    await expect.element(page.getByRole("alert").getByText(/invalid or has expired/)).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Sign in on this device" }))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: "Go to log in" }))
      .toHaveAttribute("href", "/login");
  });
});
