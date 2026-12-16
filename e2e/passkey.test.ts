import { expect, test, type BrowserContext, type Page } from "@playwright/test";

async function addAuthenticator(page: Page, context: BrowserContext) {
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function signUp(page: Page) {
  await page.goto("/setup");
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Create with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
}

test("creates an account with a passkey and signs back in with the button", async ({ page, context }) => {
  await addAuthenticator(page, context);
  await signUp(page);

  await context.clearCookies();
  await page.addInitScript(() => {
    PublicKeyCredential.isConditionalMediationAvailable = async () => false;
  });
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});

test("signs in through browser autofill without clicking", async ({ page, context }) => {
  await addAuthenticator(page, context);
  await signUp(page);

  await context.clearCookies();
  await page.goto("/login");
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});
