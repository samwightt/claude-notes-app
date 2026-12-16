import { expect, test } from "@playwright/test";
import { createPasswordAccount, resetUsers, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("pages ship a CSP and security headers without CSP violations", async ({ page }) => {
  const violations: string[] = [];
  page.on("console", (message) => {
    if (message.text().includes("Content Security Policy")) violations.push(message.text());
  });
  page.on("pageerror", (error) => violations.push(error.message));

  await createPasswordAccount(page, "Sam");
  await seedImages(2);
  await page.goto("/");
  await expect(page.locator("img").first()).toBeVisible();

  const response = await page.request.get("/");
  const csp = response.headers()["content-security-policy"];
  expect(csp).toContain("frame-ancestors 'none'");
  expect(csp).toContain("script-src 'self'");
  expect(response.headers()["x-content-type-options"]).toBe("nosniff");
  expect(response.headers()["x-frame-options"]).toBe("DENY");

  await page.goto("/settings");
  await expect(page.getByRole("radio", { name: "Dark" })).toBeVisible();
  await page.getByRole("radio", { name: "Dark" }).check();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

  expect(violations).toEqual([]);
});
