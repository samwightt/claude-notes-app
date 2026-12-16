import { expect, test } from "@playwright/test";

test("unauthenticated visitors are sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible();
});
