import { expect, test } from "@playwright/test";
import { createPasswordAccount, resetUsers } from "./helpers";

test.beforeEach(resetUsers);

const fontSize = (page: import("@playwright/test").Page, selector: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((el) => parseFloat(getComputedStyle(el).fontSize));

test.describe("touch phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test("base type is at least 13px and small type at least 11px", async ({ page }) => {
    await createPasswordAccount(page, "Sam");
    await expect(page.getByText("Nothing saved yet.")).toBeVisible();
    expect(await fontSize(page, "body")).toBeGreaterThanOrEqual(13);
    const small = await page.evaluate(() => {
      const probe = document.createElement("span");
      probe.style.fontSize = "var(--font-size-small)";
      document.body.append(probe);
      return parseFloat(getComputedStyle(probe).fontSize);
    });
    expect(small).toBeGreaterThanOrEqual(11);
  });
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("keeps the dense sizes", async ({ page }) => {
    await createPasswordAccount(page, "Sam");
    await expect(page.getByText("Nothing saved yet.")).toBeVisible();
    expect(await fontSize(page, "body")).toBe(11);
  });
});
