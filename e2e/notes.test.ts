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

test("edits a note inline, autosaves, and keeps edits after a reload", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill("Draft title");
  await page.getByRole("button", { name: "Save note" }).click();
  await page.getByRole("link", { name: "Draft title" }).click();

  await page.getByRole("button", { name: "Edit note" }).click();
  const box = page.getByRole("textbox", { name: "Note text" });
  await expect(box).toBeFocused();
  await box.pressSequentially("Final title\nwith a second line");
  await expect(page.locator("article [role=status]")).toHaveText("Saved");
  await page.reload();
  await expect(page.getByRole("button", { name: "Edit note" })).toContainText("second line");

  await page.getByRole("button", { name: "Edit note" }).press("Enter");
  await box.press("End");
  await box.pressSequentially(" and more");
  await box.press("Escape");
  await expect(page).toHaveURL(/\/items\/.+/);
  await expect(page.getByRole("button", { name: "Edit note" })).toBeFocused();
  await page.reload();
  await expect(page.getByRole("button", { name: "Edit note" })).toContainText("and more");
  await expect(page.getByRole("heading", { name: "Final title" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/$/);
});

test("steps between notes with the toolbar and arrow keys", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  for (const text of ["First note\nolder body", "Second note\nnewer body"]) {
    await page.getByRole("button", { name: "New note" }).click();
    await page.getByRole("textbox", { name: "Note" }).fill(text);
    await page.getByRole("button", { name: "Save note" }).click();
    await expect(page.getByRole("link", { name: text.split("\n")[0] })).toBeVisible();
  }

  await page.getByRole("link", { name: "Second note" }).click();
  await expect(page.getByRole("heading", { name: "Second note" })).toBeVisible();
  await expect(page.getByRole("button", { name: "← Newer" })).toBeDisabled();

  await page.getByRole("link", { name: "Older →" }).click();
  await expect(page.getByRole("heading", { name: "First note" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Older →" })).toBeDisabled();

  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("heading", { name: "Second note" })).toBeVisible();
});

test("pasting text on the board creates a note", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "Pasted idea\nsecond line");
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect(page.getByRole("link", { name: "Pasted idea" })).toBeVisible();
});

test("tags a note and finds it by that tag on the board", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.getByRole("button", { name: "New note" }).click();
  await page.getByRole("textbox", { name: "Note" }).fill("Shopping list\nmilk");
  await page.getByRole("button", { name: "Save note" }).click();
  await page.getByRole("link", { name: "Shopping list" }).click();

  const tags = page.getByRole("region", { name: "Tags" });
  await tags.getByLabel("Add a tag").fill("Errands");
  await tags.getByRole("button", { name: "Add", exact: true }).click();
  await tags.getByRole("link", { name: "Errands" }).click();

  await expect(page).toHaveURL(/\/\?tag=Errands$/);
  await expect(page.getByRole("link", { name: "Shopping list" })).toBeVisible();
});
