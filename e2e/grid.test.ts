import { expect, test } from "./test";
import { createPasswordAccount, resetUsers, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("browses 61 images across two pages", async ({ page }) => {
  await createPasswordAccount(page, "Sam");

  await seedImages(61);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  const grid = page.getByRole("list").filter({ has: page.locator('a[href^="/items/"]') });
  await expect(grid.getByRole("link")).toHaveCount(60);
  await expect(page.getByText("61 images")).toBeVisible();
  await expect(grid.getByRole("link", { name: "img-1.png" })).toBeVisible();
  await expect(grid.getByTestId("thumbnail-pending")).toHaveCount(60);

  await page.getByRole("link", { name: "Older" }).click();
  await expect(page).toHaveURL(/\/\?page=2$/);
  await expect(grid.getByRole("link")).toHaveCount(1);
  await expect(page.getByRole("link", { name: "Older" })).toHaveCount(0);

  await page.goBack();
  await expect(grid.getByRole("link")).toHaveCount(60);

  await page.keyboard.press("PageDown");
  await expect(page).toHaveURL(/\/\?page=2$/);
  await page.keyboard.press("PageUp");
  await expect(page).toHaveURL(/\/$/);

  await page.keyboard.press("l");
  await expect(grid.getByRole("link", { name: "img-1.png" })).toBeFocused();
  await page.keyboard.press("j");
  const columns = await grid.evaluate(
    (el) => getComputedStyle(el).gridTemplateColumns.split(" ").length,
  );
  await expect(grid.getByRole("link", { name: `img-${1 + columns}.png` })).toBeFocused();
  await page.keyboard.press("k");
  await expect(grid.getByRole("link", { name: "img-1.png" })).toBeFocused();
  await page.keyboard.press("End");
  await page.keyboard.press("l");
  await expect(page).toHaveURL(/\/\?page=2$/);
  await expect(grid.getByRole("link", { name: "img-61.png" })).toBeFocused();
  await page.keyboard.press("h");
  await expect(page).toHaveURL(/\/$/);
  await expect(grid.getByRole("link", { name: "img-60.png" })).toBeFocused();

  await page.goto("/?page=99");
  await expect(page).toHaveURL(/\/\?page=2$/);
});

test("selects tiles from the hover bar, tags them together and moves them to the trash", async ({
  page,
}) => {
  await createPasswordAccount(page, "Sam");
  await seedImages(3);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  for (const name of ["img-1.png", "img-2.png"]) {
    await page.getByRole("link", { name }).hover();
    await page.getByRole("checkbox", { name: `Select ${name}` }).check();
  }
  await expect(page.getByRole("status").filter({ hasText: "2 selected" })).toBeVisible();

  await page.getByRole("button", { name: "Tag…" }).click();
  await page.getByRole("combobox", { name: "Tag name" }).fill("Batch");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByText("Tagged 2 items “Batch”")).toBeVisible();
  await expect(page.getByRole("link", { name: /^Batch 2/ })).toBeVisible();

  await page.getByRole("link", { name: "img-3.png" }).hover();
  await page.getByRole("button", { name: "Trash img-3.png" }).click();
  await expect(page.getByRole("link", { name: "img-3.png" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "img-1.png" })).toBeVisible();
});
