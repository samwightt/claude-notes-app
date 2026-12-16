import { expect, test } from "@playwright/test";

// Requires the compose database to be running and migrated.
test("unauthenticated visitors are sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible();
});
