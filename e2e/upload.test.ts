import { expect, test, type Page } from "@playwright/test";

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);

async function signUp(page: Page) {
  const cdp = await page.context().newCDPSession(page);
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
}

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
  await expect(page.getByRole("alert")).toContainText("Only PNG");

  await page.keyboard.press("Escape");
  await expect(list).toBeHidden();
});

test("choosing files with the u shortcut opens the picker", async ({ page }) => {
  await signUp(page);
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("u");
  expect(await chooser).toBeTruthy();
});

test("uploads a real image through storage and the database", async ({ page }) => {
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
