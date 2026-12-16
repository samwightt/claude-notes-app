import { expect, test } from "./test";
import { createPasswordAccount, resetUsers, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("adds and removes an alias on the tag page", async ({ page }) => {
  await createPasswordAccount(page, "Sam");
  await seedImages(1);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-1.png" }).click();
  await page.getByRole("combobox", { name: "Add a tag" }).fill("humor");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("link", { name: "humor" })).toBeVisible();

  await page.goto("/?tag=humor");
  await page.getByRole("link", { name: "Edit tag" }).click();
  await expect(page).toHaveURL(/\/tags\/humor$/);

  await page.getByRole("textbox", { name: "Add an alias" }).fill("lol");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove alias lol" })).toBeVisible();

  await page.getByRole("textbox", { name: "Add an alias" }).fill("humor");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText("already used");
  await expect(page.getByRole("button", { name: /Remove alias/ })).toHaveCount(1);

  await page.goto("/tags/lol");
  await expect(page).toHaveURL(/\/tags\/humor$/);

  await page.getByRole("button", { name: "Remove alias lol" }).click();
  await expect(page.getByText("No aliases yet.")).toBeVisible();
});
