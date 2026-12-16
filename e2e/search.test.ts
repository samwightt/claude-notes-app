import { expect, test } from "./test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("/ focuses search and a query lists matching notes", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  for (const text of ["Shopping list\nmilk", "Holiday plans\nbeach"]) {
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill(text);
    await page.getByRole("button", { name: "Save note" }).click();
    await expect(page.getByRole("link", { name: text.split("\n")[0] })).toBeVisible();
  }

  await page.keyboard.press("/");
  const search = page.getByRole("searchbox", { name: "Search" });
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await search.fill("holiday");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\?q=holiday/);
  await expect(page.getByRole("link", { name: "Holiday plans" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Shopping list" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("link", { name: "Holiday plans" })).toBeVisible();
});
