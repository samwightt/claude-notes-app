import { expect, test } from "./test";
import {
  addAuthenticator,
  createAccount,
  createPasswordAccount,
  resetUsers,
  signInWithPassword,
  testPassword,
} from "./helpers";

test.beforeEach(resetUsers);

test("signs up the first user with a password, then signs back in", async ({ page, context }) => {
  await createPasswordAccount(page, "Alice");

  await context.clearCookies();
  await signInWithPassword(page, "alice");
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("shows one generic error for a wrong password and an unknown user", async ({ page }) => {
  await createPasswordAccount(page, "Alice");
  await page.context().clearCookies();

  await signInWithPassword(page, "alice", "not the right password");
  await expect(page.getByText("Wrong username or password")).toBeVisible();

  await signInWithPassword(page, "nobody", "not the right password");
  await expect(page.getByText("Wrong username or password")).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("keeps signup invite-only for password accounts too", async ({ page, browser }) => {
  await createPasswordAccount(page, "Alice");

  const stranger = await browser.newContext();
  const strangerPage = await stranger.newPage();
  await strangerPage.goto("/setup");
  await expect(strangerPage.getByRole("heading", { name: "Signup is closed" })).toBeVisible();

  const direct = await strangerPage.request.post("/api/auth/magpie/password/sign-up", {
    headers: { origin: "http://localhost:4173" },
    data: {
      context: JSON.stringify({ name: "Mallory" }),
      username: "mallory",
      password: testPassword,
    },
  });
  expect(direct.status()).toBe(403);

  await page.getByRole("button", { name: "Account menu for Alice" }).click();
  await page.getByRole("menuitem", { name: "Invite" }).click();
  await page.getByRole("button", { name: "Create invite link" }).click();
  const link = await page.getByRole("textbox").inputValue();

  await createPasswordAccount(strangerPage, "Friend", { path: link });
  await stranger.close();
});

test("adds a password to a passkey account in settings and signs in with it", async ({
  page,
  browser,
}) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await page.goto("/settings#password");

  const password = page.getByRole("region", { name: "Password" });
  await password.getByLabel("Username").fill("sam");
  await password.getByLabel("New password").fill(testPassword);
  await password.getByRole("button", { name: "Set password" }).click();
  await expect(page.getByText("Password set")).toBeVisible();
  await expect(password.getByText("sam", { exact: true })).toBeVisible();

  const fresh = await browser.newContext();
  const freshPage = await fresh.newPage();
  await signInWithPassword(freshPage, "sam");
  await expect(freshPage.getByText("Nothing saved yet.")).toBeVisible();
  await fresh.close();
});

test("refuses to remove the last sign-in method", async ({ page }) => {
  await createPasswordAccount(page, "Sam");
  await page.goto("/settings#password");
  const password = page.getByRole("region", { name: "Password" });
  await expect(password.getByRole("button", { name: "Remove password" })).toBeDisabled();
  await expect(password.getByText("This is your only way to sign in")).toBeVisible();
});

test("rate limits repeated wrong passwords", async ({ page }) => {
  await createPasswordAccount(page, "Alice");
  await page.context().clearCookies();
  for (let i = 0; i < 5; i++) {
    await signInWithPassword(page, "alice", "wrong wrong wrong");
    await expect(page.getByText("Wrong username or password")).toBeVisible();
  }
  await signInWithPassword(page, "alice", testPassword);
  await expect(page.getByText("Too many requests")).toBeVisible();
});
