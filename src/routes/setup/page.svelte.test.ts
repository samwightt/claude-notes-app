import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

const addPasskey = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const goto = vi.fn<(...args: unknown[]) => Promise<void>>();
const setInviteToken = vi.fn<(token: string | undefined) => void>();
const setSetupToken = vi.fn<(token: string | undefined) => void>();

vi.mock("../../lib/auth-client", () => ({
  passwordClients: { access: {} },
  authClient: { passkey: { addPasskey: (...args: unknown[]) => addPasskey(...args) } },
  setInviteToken: (token: string | undefined) => setInviteToken(token),
  setSetupToken: (token: string | undefined) => setSetupToken(token),
}));
vi.mock("$app/state", () => ({
  page: { url: new URL("http://localhost/setup"), state: {} },
}));
vi.mock("$app/navigation", () => ({
  goto: (...args: unknown[]) => goto(...args),
  replaceState: () => {},
  invalidateAll: () => Promise.resolve(),
  beforeNavigate: () => {},
  afterNavigate: () => {},
}));

const { default: Page } = await import("./+page.svelte");

describe("setup page", () => {
  beforeEach(() => {
    addPasskey.mockReset();
    goto.mockReset();
    setInviteToken.mockReset();
    setSetupToken.mockReset();
  });

  it("asks for a name and does not register when it is empty", async () => {
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("treats a whitespace-only name as empty", async () => {
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("   ");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("registers a passkey with the name, then goes home", async () => {
    addPasskey.mockResolvedValue({ data: {} });
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
    const [{ context, createSession }] = addPasskey.mock.calls[0] as [
      { context: string; createSession: boolean },
    ];
    expect(JSON.parse(context)).toEqual({ name: "Sam" });
    expect(createSession).toBe(true);
  });

  it("trims the name before registering", async () => {
    addPasskey.mockResolvedValue({ data: {} });
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("  Sam ");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
    expect(JSON.parse((addPasskey.mock.calls[0][0] as { context: string }).context)).toEqual({
      name: "Sam",
    });
  });

  it("shows the error from the passkey call and stays on the page", async () => {
    addPasskey.mockResolvedValue({ error: { message: "User cancelled" } });
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("User cancelled")).toBeVisible();
    expect(goto).not.toHaveBeenCalled();
  });

  it("falls back to a generic error without a message", async () => {
    addPasskey.mockResolvedValue({ error: {} });
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Passkey registration failed")).toBeVisible();
  });

  it("hands the invite token to the auth client and keeps it out of the passkey context", async () => {
    addPasskey.mockResolvedValue({ data: {} });
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: "tok",
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
    expect(setInviteToken).toHaveBeenCalledWith("tok");
    expect(JSON.parse((addPasskey.mock.calls[0][0] as { context: string }).context)).toEqual({
      name: "Sam",
    });
  });

  it("shows a closed message instead of the form when signup is closed", async () => {
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: false,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await expect.element(page.getByText("Signup is closed")).toBeVisible();
    await expect.element(page.getByRole("textbox", { name: "Name" })).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("link", { name: "Back to log in" }))
      .toHaveAttribute("href", "/login");
  });

  it("explains that the first account owns the install", async () => {
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await expect.element(page.getByText(/owns the install/)).toBeVisible();
  });

  it("tells an invited person they were invited", async () => {
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: "tok",
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await expect.element(page.getByText(/You were invited to join/)).toBeVisible();
  });

  it("shows a busy button while the passkey prompt is open, then recovers from an error", async () => {
    let finish: (value: unknown) => void = () => {};
    addPasskey.mockReturnValue(new Promise((r) => (finish = r)));
    render(Page, {
      props: {
        data: {
          signedIn: false,
          account: null,
          theme: "device" as const,
          shortcuts: {},
          open: true,
          invite: undefined,
          passwordAuth: false,
          setupTokenRequired: false,
        },
      },
    });
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    const button = page.getByRole("button", { name: "Create with passkey" });
    await button.click();
    await expect.element(button).toHaveAttribute("aria-busy", "true");
    await expect.element(button).toBeDisabled();
    finish({ error: { message: "cancelled" } });
    await expect.element(page.getByRole("alert")).toHaveTextContent("cancelled");
    await expect.element(button).toBeEnabled();
  });

  const firstAccountData = (setupTokenRequired: boolean) => ({
    signedIn: false,
    account: null,
    theme: "device" as const,
    shortcuts: {},
    open: true,
    invite: undefined,
    passwordAuth: false,
    setupTokenRequired,
  });

  it("asks for the setup token when the server requires one, and will not register without it", async () => {
    render(Page, { props: { data: firstAccountData(true) } });
    await page.getByLabelText("Name").fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Enter the setup token")).toBeVisible();
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("sends the setup token with the registration", async () => {
    addPasskey.mockResolvedValue({});
    render(Page, { props: { data: firstAccountData(true) } });
    await page.getByLabelText("Name").fill("Sam");
    await page.getByLabelText("Setup token").fill("  the-operator-token  ");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.poll(() => addPasskey.mock.calls.length).toBe(1);
    expect(setSetupToken).toHaveBeenLastCalledWith("  the-operator-token  ");
  });

  it("does not ask for a setup token when none is required", async () => {
    render(Page, { props: { data: firstAccountData(false) } });
    await expect.element(page.getByLabelText("Setup token")).not.toBeInTheDocument();
  });
});
