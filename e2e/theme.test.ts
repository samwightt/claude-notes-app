import { expect, test } from "@playwright/test";

test("theme setting applies server-side before paint and persists", async ({ page, context }) => {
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

  await page.goto("/settings");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("status")).toHaveText("Saved");

  const html = await (await page.request.get("/settings")).text();
  expect(html).toContain('data-theme="dark"');

  await page.getByRole("radio", { name: "Light" }).check();
  await expect(page.getByRole("status")).toHaveText("Saved");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("radio", { name: "Light" })).toBeChecked();

  await context.clearCookies();
  await page.goto("/login");
  await expect(page.locator("html")).not.toHaveAttribute("data-theme", /.+/);
  await page.getByRole("button", { name: "Sign in with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});
