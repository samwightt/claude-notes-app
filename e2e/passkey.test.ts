import { expect, test } from "@playwright/test";

test("creates an account with a passkey and signs back in", async ({ page, context }) => {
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

  await page.goto("/setup");
  await page.getByLabel("Name").fill("Sam");
  await page.getByRole("button", { name: "Create with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();

  await context.clearCookies();
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
});
