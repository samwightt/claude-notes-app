import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, replaceAuthenticator, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("adds a second passkey, renames it, and removes it while keeping the last one", async ({
  page,
}) => {
  const authenticator = await addAuthenticator(page);
  await createAccount(page, "Sam");
  await page.goto("/settings");
  await replaceAuthenticator(page, authenticator);

  const passkeys = page.getByRole("region", { name: "Passkeys" });
  await expect(passkeys.getByRole("button", { name: /^Remove/ })).toBeDisabled();

  await passkeys.getByRole("button", { name: "Add passkey" }).click();
  await passkeys.getByLabel("Name for the new passkey").fill("Second");
  await passkeys.getByRole("button", { name: "Create passkey" }).click();
  await expect(page.getByText("Passkey added")).toBeVisible();
  await expect(passkeys.getByRole("listitem")).toHaveCount(2);

  await passkeys.getByRole("button", { name: "Rename Second" }).click();
  await passkeys.getByLabel("New name for Second").fill("Phone");
  await passkeys.getByRole("button", { name: "Save" }).click();
  await expect(passkeys.locator("strong", { hasText: "Phone" })).toBeVisible();

  await passkeys.getByRole("button", { name: "Remove Phone" }).click();
  await passkeys.getByRole("button", { name: "Remove passkey" }).click();
  await expect(page.getByText("Passkey removed")).toBeVisible();
  await expect(passkeys.getByRole("listitem")).toHaveCount(1);
  await expect(passkeys.getByRole("button", { name: /^Remove/ })).toBeDisabled();
});
