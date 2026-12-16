import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

const passkey = vi.hoisted(() => vi.fn<(opts?: { autoFill?: boolean }) => Promise<unknown>>());

vi.mock("$app/navigation", () => ({ goto: vi.fn<() => void>() }));
vi.mock("../../lib/auth-client", () => ({ authClient: { signIn: { passkey } } }));
vi.mock("../../lib/conditional-sign-in", async (orig) => {
  const mod = await orig<typeof import("../../lib/conditional-sign-in")>();
  return {
    startConditionalSignIn: (c: Parameters<typeof mod.startConditionalSignIn>[0], s: () => void) =>
      mod.startConditionalSignIn(c, s, async () => true),
  };
});

import Page from "./+page.svelte";

describe("login page", () => {
  it("starts autofill on mount and exposes a webauthn autofill field", async () => {
    passkey.mockResolvedValue(null);
    render(Page);
    await vi.waitFor(() => expect(passkey).toHaveBeenCalledWith({ autoFill: true }));
    await expect
      .element(page.getByPlaceholder("Choose a saved passkey"))
      .toHaveAttribute("autocomplete", "username webauthn");
  });

  it("restarts autofill after a failed button sign-in", async () => {
    passkey.mockReset();
    passkey.mockResolvedValueOnce(null).mockResolvedValueOnce({ error: { message: "nope" } });
    passkey.mockResolvedValue(null);
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await expect.element(page.getByText("nope")).toBeVisible();
    await vi.waitFor(() =>
      expect(passkey.mock.calls.filter(([o]) => o?.autoFill).length).toBeGreaterThanOrEqual(2),
    );
  });
});
