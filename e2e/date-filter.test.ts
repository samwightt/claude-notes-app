import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("filters the board by date, keeps it on reload and clears it", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  for (const text of ["First note", "Second note"]) {
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill(text);
    await page.getByRole("button", { name: "Save note" }).click();
    await expect(page.getByRole("link", { name: text })).toBeVisible();
  }

  await page.getByRole("button", { name: "Today" }).click();
  await expect(page).toHaveURL(/from=\d{4}-\d{2}-\d{2}&to=\d{4}-\d{2}-\d{2}/);
  await expect(page.getByRole("link", { name: "Second note" })).toBeVisible();

  await page.getByLabel("To").fill("2020-01-01");
  await expect(page.getByText("No items match this date filter.")).toBeVisible();

  await page.reload();
  await expect(page.getByText("No items match this date filter.")).toBeVisible();

  await page.getByRole("button", { name: "Clear date filter" }).click();
  await expect(page.getByRole("link", { name: "First note" })).toBeVisible();

  await page.getByRole("button", { name: "Sort oldest first" }).click();
  await expect(page).toHaveURL(/sort=oldest/);
  const names = await page.locator("a[data-tile]").allInnerTexts();
  expect(names[0]).toContain("First note");
});
