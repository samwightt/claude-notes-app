import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("signs out from the account menu and is sent to the login page", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Alice");

  await page.getByRole("button", { name: "Account menu for Alice" }).click();
  await page.getByRole("menuitem", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login/);

  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);
});
