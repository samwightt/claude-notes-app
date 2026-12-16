import { page } from "vite-plus/test/browser";
import { describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import type { PasswordClient } from "#lib/password-client.js";
import PasswordSettings from "./PasswordSettings.svelte";

const goodPassword = "correct horse battery";

function setup(
  props: { username?: string | null; hasPassword?: boolean; passkeyCount?: number } = {},
  overrides: Partial<PasswordClient> = {},
) {
  const client: PasswordClient = {
    set: vi.fn<PasswordClient["set"]>().mockResolvedValue({}),
    remove: vi.fn<PasswordClient["remove"]>().mockResolvedValue({}),
    ...overrides,
  };
  const toasts = { success: vi.fn<(m: string) => number>(), error: vi.fn<(m: string) => number>() };
  const refresh = vi.fn<() => void>();
  render(PasswordSettings, {
    username: props.username ?? null,
    hasPassword: props.hasPassword ?? false,
    passkeyCount: props.passkeyCount ?? 1,
    client,
    refresh,
    toasts,
  });
  return { client, toasts, refresh };
}

describe("PasswordSettings without a password", () => {
  it("sets a username and password, then refreshes", async () => {
    const { client, toasts, refresh } = setup();
    await page.getByRole("textbox", { name: "Username" }).fill("sam");
    await page.getByLabelText("New password").fill(goodPassword);
    await page.getByRole("button", { name: "Set password" }).click();
    await vi.waitFor(() =>
      expect(client.set).toHaveBeenCalledWith({ username: "sam", newPassword: goodPassword }),
    );
    expect(toasts.success).toHaveBeenCalledWith("Password set");
    expect(refresh).toHaveBeenCalled();
  });

  it("explains a too-short password and does not call the server", async () => {
    const { client } = setup();
    await page.getByRole("textbox", { name: "Username" }).fill("sam");
    await page.getByLabelText("New password").fill("short");
    await page.getByRole("button", { name: "Set password" }).click();
    await expect.element(page.getByText("Use at least 12 characters")).toBeVisible();
    expect(client.set).not.toHaveBeenCalled();
  });

  it("rejects an invalid username", async () => {
    const { client } = setup();
    await page.getByRole("textbox", { name: "Username" }).fill("a b");
    await page.getByLabelText("New password").fill(goodPassword);
    await page.getByRole("button", { name: "Set password" }).click();
    await expect.element(page.getByText("Use letters, numbers", { exact: false })).toBeVisible();
    expect(client.set).not.toHaveBeenCalled();
  });

  it("shows a server refusal as an error toast and does not refresh", async () => {
    const { toasts, refresh } = setup(
      {},
      {
        set: vi
          .fn<PasswordClient["set"]>()
          .mockResolvedValue({ error: { message: "That username is taken." } }),
      },
    );
    await page.getByRole("textbox", { name: "Username" }).fill("sam");
    await page.getByLabelText("New password").fill(goodPassword);
    await page.getByRole("button", { name: "Set password" }).click();
    await vi.waitFor(() => expect(toasts.error).toHaveBeenCalledWith("That username is taken."));
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("PasswordSettings with a password", () => {
  it("shows the username and changes the password with the current one", async () => {
    const { client, toasts } = setup({ username: "sam", hasPassword: true });
    await expect.element(page.getByText("sam", { exact: true })).toBeVisible();
    await page.getByLabelText("Current password").first().fill("old password here");
    await page.getByLabelText("New password").fill(goodPassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await vi.waitFor(() =>
      expect(client.set).toHaveBeenCalledWith({
        currentPassword: "old password here",
        newPassword: goodPassword,
      }),
    );
    expect(toasts.success).toHaveBeenCalledWith("Password changed");
  });

  it("requires the current password to change it", async () => {
    const { client } = setup({ username: "sam", hasPassword: true });
    await page.getByLabelText("New password").fill(goodPassword);
    await page.getByRole("button", { name: "Change password" }).click();
    await expect.element(page.getByText("Enter your current password")).toBeVisible();
    expect(client.set).not.toHaveBeenCalled();
  });

  it("removes the password after confirming with the current one", async () => {
    const { client, toasts } = setup({ username: "sam", hasPassword: true, passkeyCount: 1 });
    await page.getByRole("button", { name: "Remove password" }).click();
    const confirm = page.getByRole("form", { name: "Confirm removing your password" });
    await confirm.getByLabelText("Current password").fill("old password here");
    await confirm.getByRole("button", { name: "Remove password" }).click();
    await vi.waitFor(() => expect(client.remove).toHaveBeenCalledWith("old password here"));
    expect(toasts.success).toHaveBeenCalledWith("Password removed");
  });

  it("cancels removal without calling the server", async () => {
    const { client } = setup({ username: "sam", hasPassword: true });
    await page.getByRole("button", { name: "Remove password" }).click();
    await page.getByRole("button", { name: "Cancel" }).click();
    await expect
      .element(page.getByRole("form", { name: "Confirm removing your password" }))
      .not.toBeInTheDocument();
    expect(client.remove).not.toHaveBeenCalled();
  });

  it("disables removing the password when there is no passkey, and says why", async () => {
    setup({ username: "sam", hasPassword: true, passkeyCount: 0 });
    await expect.element(page.getByRole("button", { name: "Remove password" })).toBeDisabled();
    await expect
      .element(page.getByText("This is your only way to sign in", { exact: false }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Remove password" }))
      .toHaveAccessibleDescription(/Add a passkey before removing the password/);
  });

  it("marks the removal buttons as danger", async () => {
    setup({ username: "sam", hasPassword: true, passkeyCount: 1 });
    await expect
      .element(page.getByRole("button", { name: "Remove password" }))
      .toHaveClass("danger");
    await page.getByRole("button", { name: "Remove password" }).click();
    await expect
      .element(
        page
          .getByRole("form", { name: "Confirm removing your password" })
          .getByRole("button", { name: "Remove password" }),
      )
      .toHaveClass("danger");
  });
});
