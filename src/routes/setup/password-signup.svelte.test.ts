import { page, userEvent } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import type { SignInClient } from "../../lib/password-client";

const addPasskey = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<unknown>>());
const goto = vi.hoisted(() => vi.fn<(...args: unknown[]) => Promise<void>>());

vi.mock("../../lib/auth-client", () => ({
  authClient: { passkey: { addPasskey } },
  passwordClients: { access: {} },
  setInviteToken: () => {},
  setSetupToken: () => {},
}));
vi.mock("$app/navigation", () => ({
  goto,
  replaceState: () => {},
  invalidateAll: () => Promise.resolve(),
  beforeNavigate: () => {},
  afterNavigate: () => {},
}));
vi.mock("$app/state", () => ({ page: { url: new URL("http://localhost/setup"), state: {} } }));

import Page from "./+page.svelte";

const data = (passwordAuth: boolean) =>
  ({ signedIn: false, theme: "device", open: true, invite: undefined, passwordAuth }) as never;

function setup(passwordAuth = true) {
  const client = {
    signIn: vi.fn<SignInClient["signIn"]>(),
    signUp: vi.fn<SignInClient["signUp"]>().mockResolvedValue({}),
  };
  render(Page, { data: data(passwordAuth), client });
  return client;
}

async function fill(name: string, username: string, password: string) {
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("textbox", { name: "Username" }).fill(username);
  await page.getByLabelText("Password").fill(password);
}

describe("setup page with password sign-up", () => {
  beforeEach(() => {
    addPasskey.mockReset();
    goto.mockReset();
  });

  it("creates the account with a password and goes home", async () => {
    const client = setup();
    await fill("Sam", "sam", "correct horse battery");
    await page.getByRole("button", { name: "Create with password" }).click();
    await vi.waitFor(() => expect(client.signUp).toHaveBeenCalledTimes(1));
    const [call] = client.signUp.mock.calls[0];
    expect(JSON.parse(call.context)).toEqual({ name: "Sam" });
    expect(call).toMatchObject({ username: "sam", password: "correct horse battery" });
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("creates a password account when Enter is pressed in the password field", async () => {
    const client = setup();
    await fill("Sam", "sam", "correct horse battery");
    await page.getByLabelText("Password").click();
    await userEvent.keyboard("{Enter}");
    await vi.waitFor(() => expect(client.signUp).toHaveBeenCalledTimes(1));
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("keeps using a passkey for the passkey button, ignoring the password fields", async () => {
    const client = setup();
    addPasskey.mockResolvedValue({ data: {} });
    await fill("Sam", "sam", "correct horse battery");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(addPasskey).toHaveBeenCalledTimes(1));
    expect(client.signUp).not.toHaveBeenCalled();
  });

  it("lets a passkey sign-up go ahead with the password fields empty", async () => {
    setup();
    addPasskey.mockResolvedValue({ data: {} });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(addPasskey).toHaveBeenCalledTimes(1));
  });

  it("explains a weak password and a bad username without calling the server", async () => {
    const client = setup();
    await fill("Sam", "a b", "short");
    await page.getByRole("button", { name: "Create with password" }).click();
    await expect.element(page.getByText("Use at least 12 characters")).toBeVisible();
    await expect.element(page.getByText("Use letters, numbers", { exact: false })).toBeVisible();
    expect(client.signUp).not.toHaveBeenCalled();
  });

  it("still needs a name for a password sign-up", async () => {
    const client = setup();
    await fill("", "sam", "correct horse battery");
    await page.getByRole("button", { name: "Create with password" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(client.signUp).not.toHaveBeenCalled();
  });

  it("re-enables both buttons after a failed or thrown sign-up", async () => {
    const client = setup();
    client.signUp.mockRejectedValue(new Error("offline"));
    await fill("Sam", "sam", "correct horse battery");
    const password = page.getByRole("button", { name: "Create with password" });
    await password.click();
    await expect.element(page.getByRole("alert")).toHaveTextContent("Could not create the account");
    await expect.element(password).toBeEnabled();
    await expect.element(page.getByRole("button", { name: "Create with passkey" })).toBeEnabled();
  });

  it("shows the server's refusal and stays put", async () => {
    const client = setup();
    client.signUp.mockResolvedValue({ error: { message: "That username is taken." } });
    await fill("Sam", "sam", "correct horse battery");
    await page.getByRole("button", { name: "Create with password" }).click();
    await expect.element(page.getByText("That username is taken.")).toBeVisible();
    expect(goto).not.toHaveBeenCalled();
  });

  it("hides the password option when password sign-in is off", async () => {
    setup(false);
    await expect.element(page.getByRole("button", { name: "Create with passkey" })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Create with password" }))
      .not.toBeInTheDocument();
  });
});
