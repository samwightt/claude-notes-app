import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("creates a note, reads it, and trashes and restores it", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill("Shopping list\nmilk\neggs");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("1 note", { exact: true })).toBeVisible();

  await page.getByRole("link", { name: "Shopping list" }).click();
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(page.getByText("milk")).toBeVisible();

  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();

  await page.getByRole("link", { name: "Trash" }).click();
  await page.getByRole("button", { name: "Restore Shopping list" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: "Shopping list" })).toBeVisible();
});
