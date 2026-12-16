import { expect, test } from "@playwright/test";

// Runs against in-memory PGlite when DATABASE_URL=pglite:// (the default here).
test("unauthenticated visitors are sent to login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("button", { name: "Sign in with passkey" })).toBeVisible();
});
