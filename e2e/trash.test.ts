import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("moves an image to the trash and restores it", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(2);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await expect(page.getByText("2 images")).toBeVisible();
  await page.getByRole("link", { name: "img-2.png" }).click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByText("1 image", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "img-2.png" })).toHaveCount(0);

  await page.getByRole("link", { name: "Trash" }).click();
  await expect(page).toHaveURL(/\/trash$/);
  await expect(page.getByText("14 days left")).toBeVisible();
  await page.getByRole("button", { name: "Restore img-2.png" }).click();
  await expect(page.getByText("The trash is empty.")).toBeVisible();

  await page.goto("/");
  await expect(page.getByRole("link", { name: "img-2.png" })).toBeVisible();
});

test("undoes a trash from the toast after leaving the detail view", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(2);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-2.png" }).click();
  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "img-2.png" })).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: "img-2.png" })).toBeVisible();
  await expect(page.getByText("2 images")).toBeVisible();
  await expect(page.getByText("Moved to trash")).toHaveCount(0);
});

test("undoes a trash from the board with the z shortcut", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(2);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-2.png" }).focus();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Moved to trash")).toBeVisible();
  await page.keyboard.press("z");
  await expect(page.getByRole("link", { name: "img-2.png" })).toBeVisible();
});
