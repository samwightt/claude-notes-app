import { expect, test } from "@playwright/test";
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
  await expect(link).toHaveAttribute("href", "https://example.com/article");
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("data-status", "pending");
  await expect(page.getByText("Nothing saved yet.")).toHaveCount(0);

  await page.reload();
  await expect(link).toBeVisible();
});
