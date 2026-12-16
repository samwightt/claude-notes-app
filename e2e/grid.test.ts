import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("browses 61 images across two pages", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await seedImages(61);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  const grid = page.getByRole("list").filter({ has: page.locator('a[href^="/items/"]') });
  await expect(grid.getByRole("link")).toHaveCount(60);
  await expect(page.getByText("61 images")).toBeVisible();
  await expect(grid.getByRole("link", { name: "img-1.png" })).toBeVisible();
  await expect(grid.getByTestId("thumbnail-placeholder")).toHaveCount(60);

  await page.getByRole("link", { name: "Older" }).click();
  await expect(page).toHaveURL(/\/\?page=2$/);
  await expect(grid.getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Older" })).toHaveCount(0);

  await page.goBack();
  await expect(grid.getByRole("link")).toHaveCount(60);

  await page.keyboard.press("l");
  await expect(page).toHaveURL(/\/\?page=2$/);
  await page.keyboard.press("h");
  await expect(page).toHaveURL(/\/$/);

  await page.goto("/?page=99");
  await expect(page).toHaveURL(/\/\?page=2$/);
});
