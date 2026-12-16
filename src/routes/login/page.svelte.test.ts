import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

const signInPasskey = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const goto = vi.fn<(...args: unknown[]) => Promise<void>>();

vi.mock("../../lib/auth-client", () => ({
  authClient: { signIn: { passkey: (...args: unknown[]) => signInPasskey(...args) } },
}));
vi.mock("$app/navigation", () => ({ goto: (...args: unknown[]) => goto(...args) }));

const { default: Page } = await import("./+page.svelte");

describe("login page", () => {
  beforeEach(() => {
    signInPasskey.mockReset();
    goto.mockReset();
  });

  it("links to account creation", async () => {
    render(Page);
    await expect
      .element(page.getByRole("link", { name: "Create an account" }))
      .toHaveAttribute("href", "/setup");
  });

  it("goes to the home page after a successful sign-in", async () => {
    signInPasskey.mockResolvedValue({ data: {} });
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
  });

  it("shows the server error and stays on the page", async () => {
    signInPasskey.mockResolvedValue({ error: { message: "Passkey not recognised" } });
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await expect.element(page.getByText("Passkey not recognised")).toBeVisible();
    expect(goto).not.toHaveBeenCalled();
  });

  it("falls back to a generic error without a message", async () => {
    signInPasskey.mockResolvedValue({ error: {} });
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await expect.element(page.getByText("Sign in failed")).toBeVisible();
  });
});
