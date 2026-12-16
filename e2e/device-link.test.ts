import { CLIENT_IP_HEADER, expect, test } from "./test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

test("signs a new device in with a one-time link, adds its passkey, then the link is dead", async ({
  page,
  browser,
}) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await page.goto("/settings#devices");

  const devices = page.getByRole("region", { name: "Other devices" });
  await devices.getByRole("button", { name: "Create sign-in link" }).click();
  const link = await devices.getByLabel("Sign-in link").inputValue();
  expect(link).toMatch(/\/device-link\/[\w-]{43}$/);
  await expect(devices.getByRole("img", { name: /QR code/ }).locator("svg")).toBeVisible();

  const phone = await browser.newContext({
    baseURL: "http://localhost:4173",
    extraHTTPHeaders: { [CLIENT_IP_HEADER]: "10.200.0.1" },
  });
  const phonePage = await phone.newPage();
  await addAuthenticator(phonePage);
  await phonePage.goto(link);
  await phonePage.getByRole("button", { name: "Sign in on this device" }).click();
  await expect(phonePage).toHaveURL(/\/add-device$/);
  await phonePage.getByLabel("Passkey name").fill("Phone");
  await phonePage.getByRole("button", { name: "Create passkey" }).click();
  await expect(phonePage.getByRole("button", { name: "Upload images" })).toBeVisible();

  await phonePage.goto(link);
  await expect(phonePage.getByText("This link is invalid or has expired.")).toBeVisible();
  await expect(phonePage.getByRole("button", { name: "Sign in on this device" })).toHaveCount(0);

  await page.reload();
  await expect(devices.getByText("Outstanding links")).toHaveCount(0);
  await page.getByRole("tab", { name: "Passkeys" }).click();
  await expect(
    page.getByRole("region", { name: "Passkeys" }).locator("strong", { hasText: "Phone" }),
  ).toBeVisible();

  await phone.close();
});

test("a revoked link cannot be used", async ({ page, browser }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await page.goto("/settings#devices");

  const devices = page.getByRole("region", { name: "Other devices" });
  await devices.getByRole("button", { name: "Create sign-in link" }).click();
  const link = await devices.getByLabel("Sign-in link").inputValue();
  await devices.getByRole("button", { name: /^Revoke link created/ }).click();
  await expect(devices.getByText("Outstanding links")).toHaveCount(0);

  const other = await browser.newContext({
    baseURL: "http://localhost:4173",
    extraHTTPHeaders: { [CLIENT_IP_HEADER]: "10.200.0.2" },
  });
  const otherPage = await other.newPage();
  await otherPage.goto(link);
  await expect(otherPage.getByText("This link is invalid or has expired.")).toBeVisible();
  await other.close();
});
