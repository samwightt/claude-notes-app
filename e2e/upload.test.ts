import { expect, test, type Page } from "@playwright/test";
import { addAuthenticator, createAccount, resetUsers } from "./helpers";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function signUp(page: Page) {
  await addAuthenticator(page);
  await createAccount(page, "Alice");
}

test.beforeEach(resetUsers);

test("uploads pasted and dropped images and reports a rejected file", async ({ page }) => {
  await page.route("**/api/upload", (route) =>
    route.fulfill({ status: 201, json: { id: "stub" } }),
  );
  await signUp(page);

  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "pasted.png", { type: "image/png" }));
    document.body.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  }, png.toString("base64"));
  const toast = page.getByRole("region", { name: "Uploads" });
  await expect(toast.getByText("pasted.png")).toBeVisible();
  await expect(toast.locator('[data-status="done"]')).toHaveCount(1);
  await expect(toast).toBeHidden({ timeout: 10_000 });

  await page.unroute("**/api/upload");
  await page.route("**/api/upload", async (route) => {
    const body = route.request().postData() ?? "";
    if (body.includes("notes.txt")) {
      await route.fulfill({
        status: 415,
        json: { message: "Only PNG, JPEG, GIF, WebP and AVIF images are accepted." },
      });
    } else {
      await route.fulfill({ status: 201, json: { id: "stub" } });
    }
  });

  await page.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const data = new DataTransfer();
    data.items.add(new File([bytes], "one.png", { type: "image/png" }));
    data.items.add(new File(["hello"], "notes.txt", { type: "text/plain" }));
    data.items.add(new File([bytes], "two.png", { type: "image/png" }));
    for (const type of ["dragenter", "dragover", "drop"]) {
      document.body.dispatchEvent(
        new DragEvent(type, { dataTransfer: data, bubbles: true, cancelable: true }),
      );
    }
  }, png.toString("base64"));

  const list = page.getByRole("region", { name: "Uploads" });
  await expect(list.locator('[data-status="done"]')).toHaveCount(2);
  await expect(list.locator('[data-status="error"]')).toHaveCount(1);
  await expect(page.getByRole("alert")).toContainText("This file type isn't supported");

  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
});

test("retries a failed upload", async ({ page }) => {
  let attempts = 0;
  await page.route("**/api/upload", (route) => {
    attempts++;
    return attempts === 1
      ? route.fulfill({ status: 500, body: "Internal Error" })
      : route.fulfill({ status: 201, json: { id: "stub" } });
  });
  await signUp(page);
  await page.getByTestId("upload-input").setInputFiles({
    name: "flaky.png",
    mimeType: "image/png",
    buffer: png,
  });

  const toast = page.getByRole("region", { name: "Uploads" });
  await expect(toast.getByRole("alert")).toContainText("The server had a problem");
  await expect(toast).not.toContainText("Internal Error");
  await toast.getByRole("button", { name: "Retry" }).first().click();
  await expect(toast.locator('[data-status="done"]')).toHaveCount(1);
});

test("choosing files with the u shortcut opens the picker", async ({ page }) => {
  // Playwright turns on file chooser interception asynchronously after the listener is added.
  // Subscribing before sign-up gives it time to take effect before `u` is pressed.
  const chooser = page.waitForEvent("filechooser");
  await signUp(page);
  await page.keyboard.press("u");
  expect(await chooser).toBeTruthy();
});

test("uploads a real image through the unstubbed endpoint", async ({ page }) => {
  await signUp(page);
  await page.getByTestId("upload-input").setInputFiles({
    name: "real.png",
    mimeType: "image/png",
    buffer: png,
  });

  const toast = page.getByRole("region", { name: "Uploads" });
  await expect(toast.getByText("real.png")).toBeVisible();
  await expect(toast.locator('[data-status="done"]')).toHaveCount(1);
  await expect(toast.locator('[data-status="error"]')).toHaveCount(0);
});
