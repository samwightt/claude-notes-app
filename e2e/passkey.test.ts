import { expect, test } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("creates an account with a passkey and signs back in with the button", async ({
  page,
  context,
}) => {
  await addAuthenticator(page);
  await createAccount(page, "Alice");

  await context.clearCookies();
  await page.addInitScript(() => {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("signs in through browser autofill without clicking", async ({ page, context }) => {
  await addAuthenticator(page);
  await createAccount(page, "Alice");

  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("closes signup after the first user and opens it again with an invite", async ({
  page,
  browser,
}) => {
  await addAuthenticator(page);
  await createAccount(page, "Alice");

  const stranger = await browser.newContext();
  const strangerPage = await stranger.newPage();
  await strangerPage.goto("/setup");
  await expect(strangerPage.getByRole("heading", { name: "Signup is closed" })).toBeVisible();
  await strangerPage.goto("/setup?invite=not-a-real-token");
  await expect(strangerPage.getByRole("heading", { name: "Signup is closed" })).toBeVisible();

  await page.getByRole("link", { name: "Invite" }).click();
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = await page.getByRole("textbox").inputValue();
  expect(link).toContain("/setup?invite=");

  await addAuthenticator(strangerPage);
  await createAccount(strangerPage, "Friend", link);

  await strangerPage.context().clearCookies();
  await strangerPage.goto(link);
  await expect(strangerPage.getByRole("heading", { name: "Signup is closed" })).toBeVisible();
  await stranger.close();
});
