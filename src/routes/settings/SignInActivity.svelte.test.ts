import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import SignInActivity from "./SignInActivity.svelte";

const at = new Date("2026-12-16T10:00:00Z");

describe("SignInActivity", () => {
  it("lists sign-ins and failed attempts with method and device", async () => {
    render(SignInActivity, {
      activity: [
        { id: "a", method: "passkey", success: true, device: "Safari on iOS", createdAt: at },
        { id: "b", method: "password", success: false, device: "Chrome on Windows", createdAt: at },
      ],
    });
    await expect.element(page.getByRole("cell", { name: "Signed in" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Failed attempt" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Passkey" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Password" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Safari on iOS" })).toBeVisible();
    await expect.element(page.getByRole("cell", { name: "Chrome on Windows" })).toBeVisible();
  });

  it("says so when nothing is recorded", async () => {
    render(SignInActivity, { activity: [] });
    await expect.element(page.getByText("No sign-ins recorded yet.")).toBeVisible();
  });

  it("offers sign out everywhere, with an option to include this device", async () => {
    render(SignInActivity, { activity: [] });
    await expect.element(page.getByRole("button", { name: "Sign out everywhere" })).toBeVisible();
    await expect.element(page.getByRole("checkbox", { name: /this device/ })).not.toBeChecked();
  });
});
