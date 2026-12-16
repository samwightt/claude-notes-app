import { page } from "vite-plus/test/browser";
import { beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";

const addPasskey = vi.fn<(...args: unknown[]) => Promise<unknown>>();
const goto = vi.fn<(...args: unknown[]) => Promise<void>>();

vi.mock("../../lib/auth-client", () => ({
  authClient: { passkey: { addPasskey: (...args: unknown[]) => addPasskey(...args) } },
}));
vi.mock("$app/navigation", () => ({
  goto: (...args: unknown[]) => goto(...args),
  invalidateAll: () => Promise.resolve(),
  beforeNavigate: () => {},
  afterNavigate: () => {},
}));

const { default: Page } = await import("./+page.svelte");

describe("setup page", () => {
  beforeEach(() => {
    addPasskey.mockReset();
    goto.mockReset();
  });

  it("asks for a name and does not register when it is empty", async () => {
    render(Page);
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("treats a whitespace-only name as empty", async () => {
    render(Page);
    await page.getByRole("textbox", { name: "Name" }).fill("   ");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(addPasskey).not.toHaveBeenCalled();
  });

  it("registers a passkey with a generated id and the name, then goes home", async () => {
    addPasskey.mockResolvedValue({ data: {} });
    render(Page);
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(goto).toHaveBeenCalledWith("/", { invalidateAll: true }));
    const [{ context, createSession }] = addPasskey.mock.calls[0] as [
      { context: string; createSession: boolean },
    ];
    expect(context).toMatch(/^[0-9a-f-]{36}:Sam$/);
    expect(createSession).toBe(true);
  });

  it("trims the name before registering", async () => {
    addPasskey.mockResolvedValue({ data: {} });
    render(Page);
    await page.getByRole("textbox", { name: "Name" }).fill("  Sam ");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await vi.waitFor(() => expect(addPasskey).toHaveBeenCalled());
    expect((addPasskey.mock.calls[0][0] as { context: string }).context).toMatch(/:Sam$/);
  });

  it("shows the error from the passkey call and stays on the page", async () => {
    addPasskey.mockResolvedValue({ error: { message: "User cancelled" } });
    render(Page);
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("User cancelled")).toBeVisible();
    expect(goto).not.toHaveBeenCalled();
  });

  it("falls back to a generic error without a message", async () => {
    addPasskey.mockResolvedValue({ error: {} });
    render(Page);
    await page.getByRole("textbox", { name: "Name" }).fill("Sam");
    await page.getByRole("button", { name: "Create with passkey" }).click();
    await expect.element(page.getByText("Passkey registration failed")).toBeVisible();
  });
});
