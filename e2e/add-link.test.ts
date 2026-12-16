import { expect, test } from "./test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("adds a link from the board with the keyboard shortcut", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.keyboard.press("a");
  const input = page.getByRole("textbox", { name: "Link" });
  await expect(input).toBeFocused();

  await input.fill("ftp://example.com");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("alert")).toContainText("Enter an http or https URL");

  await input.fill("example.com/article");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Link saved")).toBeVisible();
  const link = page.getByRole("link", { name: "example.com, preview pending" });
  await expect(link).toHaveAttribute("href", /^\/items\/[0-9a-f-]+$/);
  await expect(page.getByRole("link", { name: "Open example.com in a new tab" })).toHaveAttribute(
    "href",
    "https://example.com/article",
  );
  await expect(link).toHaveAttribute("data-status", "pending");
  await expect(page.getByText("Nothing saved yet.")).toHaveCount(0);

  await page.reload();
  await expect(link).toBeVisible();
});

test("opens a saved link's detail view and moves it to the trash", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await page.keyboard.press("a");
  await page.getByRole("textbox", { name: "Link" }).fill("example.com/article");
  await page.keyboard.press("Enter");
  await page.getByRole("link", { name: "example.com, preview pending" }).click();

  await expect(page).toHaveURL(/\/items\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "example.com" })).toBeVisible();
  await expect(page.getByRole("link", { name: "https://example.com/article" })).toHaveAttribute(
    "target",
    "_blank",
  );
  await expect(page.getByText("Fetching the page…")).toBeVisible();

  await page.getByRole("button", { name: "Move to trash" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/trash");
  await expect(page.getByRole("button", { name: "Restore example.com" })).toBeVisible();
});

test("pasting a URL opens a prefilled Add link panel that Enter saves", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");

  await page.evaluate(() => {
    const data = new DataTransfer();
    data.setData("text/plain", "https://example.com/pasted");
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  const input = page.getByRole("textbox", { name: "Link" });
  await expect(input).toHaveValue("https://example.com/pasted");
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();

  await page.keyboard.press("Enter");
  await expect(page.getByRole("link", { name: "example.com, preview pending" })).toBeVisible();
});
