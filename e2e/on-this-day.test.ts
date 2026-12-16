import { expect, test } from "./test";
import { createPasswordAccount, resetUsers, seedMemories } from "./helpers";

test.beforeEach(resetUsers);

test("shows what was saved on this day in earlier years, grouped by year", async ({ page }) => {
  await createPasswordAccount(page, "Sam");
  await seedMemories();
  await page.getByRole("link", { name: "On this day" }).click();
  await expect(page).toHaveURL(/\/on-this-day\?tz=/);
  await expect(page.getByRole("heading", { name: "1 year ago" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "3 years ago" })).toBeVisible();
  await expect(page.getByRole("link", { name: /A note from 3 years ago/ }).first()).toBeVisible();

  await page.getByRole("link", { name: "Taken" }).click();
  await expect(page.getByText("Nothing saved on this day in earlier years.")).toBeVisible();
});
