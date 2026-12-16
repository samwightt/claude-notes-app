import { page, userEvent } from "vite-plus/test/browser";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import type { PasskeyClient, PasskeyRow } from "#lib/passkeys.js";
import PasskeySettings from "./PasskeySettings.svelte";

const row = (id: string, name: string | null): PasskeyRow => ({
  id,
  name,
  createdAt: "2026-12-16T00:00:00.000Z",
  deviceType: "multiDevice",
  backedUp: true,
});

function setup(
  passkeys: PasskeyRow[],
  overrides: Partial<PasskeyClient> = {},
  canRemoveLast = false,
) {
  const client: PasskeyClient = {
    add: vi.fn<PasskeyClient["add"]>().mockResolvedValue({}),
    rename: vi.fn<PasskeyClient["rename"]>().mockResolvedValue({}),
    remove: vi.fn<PasskeyClient["remove"]>().mockResolvedValue({}),
    ...overrides,
  };
  const toasts = { success: vi.fn<(m: string) => number>(), error: vi.fn<(m: string) => number>() };
  const refresh = vi.fn<() => void>();
  render(PasskeySettings, { passkeys, client, refresh, toasts, canRemoveLast });
  return { client, toasts, refresh };
}

describe("PasskeySettings list", () => {
  it("shows name, created date and device state", async () => {
    setup([row("p1", "1Password"), row("p2", null)]);
    await expect.element(page.getByText("1Password").first()).toBeVisible();
    await expect.element(page.getByText("Unnamed passkey").first()).toBeVisible();
    await expect
      .element(page.getByText("Added Dec 16, 2026 · Synced passkey, backed up").first())
      .toBeVisible();
  });

  it("disables removing the only passkey and explains why", async () => {
    setup([row("p1", "1Password")]);
    await expect.element(page.getByRole("button", { name: "Remove 1Password" })).toBeDisabled();
    await expect
      .element(page.getByText("This is your only passkey", { exact: false }))
      .toBeVisible();
  });
});

describe("PasskeySettings with a password", () => {
  it("lets the only passkey be removed when a password remains", async () => {
    setup([row("p1", "1Password")], {}, true);
    await expect.element(page.getByRole("button", { name: "Remove 1Password" })).toBeEnabled();
    await expect
      .element(page.getByText("This is your only passkey", { exact: false }))
      .not.toBeInTheDocument();
  });
});

describe("PasskeySettings add", () => {
  it("asks for a name, adds the passkey, and refreshes", async () => {
    const { client, toasts, refresh } = setup([row("p1", "1Password")]);
    await page.getByRole("button", { name: "Add passkey" }).click();
    await page.getByLabelText("Name for the new passkey").fill("Phone");
    await page.getByRole("button", { name: "Create passkey" }).click();
    await vi.waitFor(() => expect(client.add).toHaveBeenCalledWith("Phone"));
    await vi.waitFor(() => expect(toasts.success).toHaveBeenCalledWith("Passkey added"));
    expect(refresh).toHaveBeenCalled();
  });

  it("requires a name", async () => {
    const { client } = setup([row("p1", "1Password")]);
    await page.getByRole("button", { name: "Add passkey" }).click();
    await page.getByRole("button", { name: "Create passkey" }).click();
    await expect.element(page.getByText("Enter a name")).toBeVisible();
    expect(client.add).not.toHaveBeenCalled();
  });

  it("shows the error and keeps the form when adding fails", async () => {
    const { toasts, refresh } = setup([row("p1", "1Password")], {
      add: vi.fn<PasskeyClient["add"]>().mockResolvedValue({ error: { message: "Cancelled" } }),
    });
    await page.getByRole("button", { name: "Add passkey" }).click();
    await page.getByLabelText("Name for the new passkey").fill("Phone");
    await page.getByRole("button", { name: "Create passkey" }).click();
    await vi.waitFor(() => expect(toasts.error).toHaveBeenCalledWith("Cancelled"));
    expect(refresh).not.toHaveBeenCalled();
    await expect.element(page.getByLabelText("Name for the new passkey")).toBeVisible();
  });

  it("opens the add form with the a shortcut", async () => {
    setup([row("p1", "1Password")]);
    registry.dispatch("a");
    await expect.element(page.getByLabelText("Name for the new passkey")).toBeVisible();
  });
});

describe("PasskeySettings escape from a form", () => {
  const onKeydown = (event: KeyboardEvent) => handleKeydown(registry, event);
  beforeEach(() => window.addEventListener("keydown", onKeydown));
  afterEach(() => window.removeEventListener("keydown", onKeydown));

  it("closes the add form with Escape while typing in it", async () => {
    setup([row("p1", "1Password")]);
    await page.getByRole("button", { name: "Add passkey" }).click();
    await page.getByLabelText("Name for the new passkey").fill("Ph");
    await userEvent.keyboard("{Escape}");
    await expect.element(page.getByLabelText("Name for the new passkey")).not.toBeInTheDocument();
  });

  it("ignores the a shortcut while another edit is open", async () => {
    setup([row("p1", "Old"), row("p2", "Other")]);
    await page.getByRole("button", { name: "Remove Old" }).click();
    registry.dispatch("a");
    await expect.element(page.getByLabelText("Name for the new passkey")).not.toBeInTheDocument();
  });
});

describe("PasskeySettings danger buttons", () => {
  it("styles the remove actions as danger", async () => {
    setup([row("p1", "Old"), row("p2", "Other")]);
    await expect.element(page.getByRole("button", { name: "Remove Old" })).toHaveClass("danger");
    await page.getByRole("button", { name: "Remove Old" }).click();
    await expect
      .element(page.getByRole("button", { name: "Remove passkey" }))
      .toHaveClass("danger");
  });
});

describe("PasskeySettings rename", () => {
  it("renames a passkey", async () => {
    const { client, toasts } = setup([row("p1", "Old"), row("p2", "Other")]);
    await page.getByRole("button", { name: "Rename Old" }).click();
    const input = page.getByLabelText("New name for Old");
    await input.fill("New");
    await page.getByRole("button", { name: "Save" }).click();
    await vi.waitFor(() => expect(client.rename).toHaveBeenCalledWith("p1", "New"));
    expect(toasts.success).toHaveBeenCalledWith("Passkey renamed");
  });
});

describe("PasskeySettings remove", () => {
  it("asks for confirmation in the page before removing", async () => {
    const { client, toasts } = setup([row("p1", "Old"), row("p2", "Other")]);
    await page.getByRole("button", { name: "Remove Old" }).click();
    expect(client.remove).not.toHaveBeenCalled();
    await page.getByRole("button", { name: "Remove passkey" }).click();
    await vi.waitFor(() => expect(client.remove).toHaveBeenCalledWith("p1"));
    expect(toasts.success).toHaveBeenCalledWith("Passkey removed");
  });

  it("cancels with Escape without removing", async () => {
    const { client } = setup([row("p1", "Old"), row("p2", "Other")]);
    await page.getByRole("button", { name: "Remove Old" }).click();
    registry.dispatch("Escape");
    await expect.element(page.getByRole("button", { name: "Remove Old" })).toBeVisible();
    expect(client.remove).not.toHaveBeenCalled();
  });

  it("marks the confirm button busy and disabled while removing", async () => {
    let finish: (value: object) => void = () => {};
    const pending = new Promise<object>((resolve) => (finish = resolve));
    setup([row("p1", "Old"), row("p2", "Other")], {
      remove: vi.fn<PasskeyClient["remove"]>().mockReturnValue(pending),
    });
    await page.getByRole("button", { name: "Remove Old" }).click();
    await page.getByRole("button", { name: "Remove passkey" }).click();
    const confirm = page.getByRole("button", { name: "Remove passkey" });
    await expect.element(confirm).toBeDisabled();
    await expect.element(confirm).toHaveAttribute("aria-busy", "true");
    finish({});
    await expect.element(confirm).not.toBeInTheDocument();
  });

  it("reports a server refusal", async () => {
    const { toasts } = setup([row("p1", "Old"), row("p2", "Other")], {
      remove: vi.fn<PasskeyClient["remove"]>().mockResolvedValue({ error: { message: "No." } }),
    });
    await page.getByRole("button", { name: "Remove Old" }).click();
    await page.getByRole("button", { name: "Remove passkey" }).click();
    await vi.waitFor(() => expect(toasts.error).toHaveBeenCalledWith("No."));
  });
});
