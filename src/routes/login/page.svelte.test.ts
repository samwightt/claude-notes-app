import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

const passkey = vi.hoisted(() => vi.fn<(opts?: { autoFill?: boolean }) => Promise<unknown>>());

const goto = vi.hoisted(() => vi.fn<(...args: unknown[]) => void>());
vi.mock("$app/navigation", () => ({
  goto,
  beforeNavigate: () => {},
  afterNavigate: () => {},
  invalidateAll: () => Promise.resolve(),
}));
vi.mock("../../lib/auth-client", () => ({
  authClient: { signIn: { passkey } },
  passwordClients: { access: {} },
}));
vi.mock("../../lib/conditional-sign-in", async (orig) => {
  const mod = await orig<typeof import("../../lib/conditional-sign-in")>();
  return {
    startConditionalSignIn: (c: Parameters<typeof mod.startConditionalSignIn>[0], s: () => void) =>
      mod.startConditionalSignIn(c, s, async () => true),
  };
});

import type { SignInClient } from "../../lib/password-client";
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

  it("links to account creation", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    render(Page);
    await expect
      .element(page.getByRole("link", { name: "Create an account" }))
      .toHaveAttribute("href", "/setup");
  });

  it("goes home after a successful button sign-in", async () => {
    goto.mockReset();
    passkey.mockReset();
    passkey.mockResolvedValueOnce(null).mockResolvedValueOnce({ data: {} });
    passkey.mockResolvedValue(null);
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
  });

  it("falls back to a generic message when the error has none", async () => {
    passkey.mockReset();
    passkey.mockResolvedValueOnce(null).mockResolvedValueOnce({ error: {} });
    passkey.mockResolvedValue(null);
    render(Page);
    await page.getByRole("button", { name: "Sign in with passkey" }).click();
    await expect.element(page.getByText("Sign in failed")).toBeVisible();
  });
});

describe("login page busy state", () => {
  it("disables and marks the passkey button busy while the prompt is open", async () => {
    passkey.mockReset();
    let finish: (value: unknown) => void = () => {};
    passkey.mockResolvedValueOnce(null).mockReturnValueOnce(new Promise((r) => (finish = r)));
    passkey.mockResolvedValue(null);
    render(Page);
    const button = page.getByRole("button", { name: "Sign in with passkey" });
    await button.click();
    await expect.element(button).toHaveAttribute("aria-busy", "true");
    await expect.element(button).toBeDisabled();
    finish({ error: { message: "cancelled" } });
    await expect.element(page.getByRole("alert")).toHaveTextContent("cancelled");
    await expect.element(button).toBeEnabled();
    await expect.element(button).toHaveAttribute("aria-busy", "false");
  });
});

describe("login page when the passkey call throws", () => {
  it("re-enables the button and shows a generic error", async () => {
    passkey.mockReset();
    passkey.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("offline"));
    passkey.mockResolvedValue(null);
    render(Page);
    const button = page.getByRole("button", { name: "Sign in with passkey" });
    await button.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Sign in failed");
    await expect.element(button).toBeEnabled();
  });
});

describe("login page with password sign-in", () => {
  const client = () => ({
    signIn: vi.fn<SignInClient["signIn"]>().mockResolvedValue({}),
    signUp: vi.fn<SignInClient["signUp"]>(),
  });

  it("offers a username and password form next to the passkey button", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    render(Page, { data: { passwordAuth: true }, client: client() });
    await expect.element(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
    await expect.element(page.getByLabelText("Password")).toHaveAttribute("type", "password");
    await expect.element(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible();
    await expect
      .element(page.getByRole("textbox", { name: "Username" }))
      .toHaveAttribute("autocomplete", "username webauthn");
  });

  it("hides the password form when password sign-in is off", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    render(Page, { data: { passwordAuth: false }, client: client() });
    await expect.element(page.getByLabelText("Password")).not.toBeInTheDocument();
  });

  it("signs in with the username and password, then goes home", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    goto.mockReset();
    const c = client();
    render(Page, { data: { passwordAuth: true }, client: c });
    await page.getByRole("textbox", { name: "Username" }).fill("sam");
    await page.getByLabelText("Password").fill("correct horse battery");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await vi.waitFor(() =>
      expect(c.signIn).toHaveBeenCalledWith({ username: "sam", password: "correct horse battery" }),
    );
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
  });

  it("shows the server's generic error and stays on the page", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    goto.mockReset();
    const c = client();
    c.signIn.mockResolvedValue({ error: { message: "Wrong username or password" } });
    render(Page, { data: { passwordAuth: true }, client: c });
    await page.getByRole("textbox", { name: "Username" }).fill("sam");
    await page.getByLabelText("Password").fill("not the password");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect.element(page.getByText("Wrong username or password")).toBeVisible();
    expect(goto).not.toHaveBeenCalled();
  });

  it("asks for both fields before calling the server", async () => {
    passkey.mockReset();
    passkey.mockResolvedValue(null);
    const c = client();
    render(Page, { data: { passwordAuth: true }, client: c });
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect.element(page.getByText("Enter your username")).toBeVisible();
    await expect.element(page.getByText("Enter your password")).toBeVisible();
    expect(c.signIn).not.toHaveBeenCalled();
  });
});
