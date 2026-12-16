import { expect, test } from "./test";
import { addAuthenticator, createAccount, resetUsers, seedGroup, seedImages } from "./helpers";

test.beforeEach(resetUsers);

test("opens an image from the board, steps through neighbours and goes back", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(3);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-2.png" }).click();
  await expect(page).toHaveURL(/\/items\/[0-9a-f-]+$/);
  await expect(page.getByRole("heading", { name: "img-2.png" })).toBeVisible();
  const details = page
    .getByRole("list", { name: "Image details" })
    .or(page.getByLabel("Image details"));
  await expect(details.getByText("Uploaded")).toBeVisible();

  await page.keyboard.press("l");
  await expect(page.getByRole("heading", { name: "img-3.png" })).toBeVisible();
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("heading", { name: "img-2.png" })).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.getByRole("heading", { name: "img-1.png" })).toBeVisible();

  await page.keyboard.press("Escape");
  await expect(page).toHaveURL(/\/$/);
});

test("adds and removes tags on an image", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(2);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-2.png" }).click();
  const tags = page.getByRole("region", { name: "Tags" });
  await tags.getByLabel("Add a tag").fill("Memes");
  await tags.getByRole("button", { name: "Add", exact: true }).click();
  await expect(tags.getByText("Memes", { exact: true })).toBeVisible();

  await tags.getByLabel("Add a tag").fill("memes");
  await tags.getByRole("button", { name: "Add", exact: true }).click();
  await expect(tags.getByText("Memes", { exact: true })).toHaveCount(1);

  await tags.getByRole("button", { name: "Remove tag Memes" }).click();
  await expect(tags.getByText("No tags yet.")).toBeVisible();
});

test("filters the board by a tag from the detail view", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  await seedImages(3);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto("/");
  await page.getByRole("link", { name: "img-2.png" }).click();
  const tags = page.getByRole("region", { name: "Tags" });
  await tags.getByLabel("Add a tag").fill("Reference");
  await tags.getByRole("button", { name: "Add", exact: true }).click();
  await tags.getByRole("link", { name: "Reference" }).click();

  await expect(page).toHaveURL(/\/\?tag=Reference$/);
  await expect(page.getByRole("link", { name: "img-2.png" })).toBeVisible();
  await expect(page.getByRole("link", { name: "img-1.png" })).toHaveCount(0);

  await page.getByRole("link", { name: "Clear filter" }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("link", { name: "img-1.png" })).toBeVisible();
});

test("steps through a group from its detail view and keeps the position in the URL", async ({
  page,
}) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  const groupId = await seedGroup(3);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto(`/items/${groupId}`);
  await expect(page.getByRole("heading", { name: "Road trip" })).toBeVisible();
  await expect(page.getByText("1 of 3")).toBeVisible();

  await page.keyboard.press("l");
  await expect(page).toHaveURL(new RegExp(`/items/${groupId}\\?n=2$`));
  await expect(page.getByText("2 of 3")).toBeVisible();

  await page.getByRole("link", { name: "Next →" }).click();
  await expect(page.getByText("3 of 3")).toBeVisible();
  await expect(page.getByRole("button", { name: "Next →" })).toBeDisabled();

  const tags = page.getByRole("region", { name: "Tags" });
  await tags.getByLabel("Add a tag").fill("Roadtrip");
  await tags.getByRole("button", { name: "Add", exact: true }).click();
  await expect(tags.getByText("Roadtrip", { exact: true })).toBeVisible();

  await page.goBack();
  await expect(page.getByText("2 of 3")).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.getByText("1 of 3")).toBeVisible();
});

test("reorders, removes and ungroups images in edit mode", async ({ page }) => {
  await addAuthenticator(page);
  await createAccount(page, "Sam");
  const groupId = await seedGroup(3);
  await page.route("**/items/*/thumbnail", (route) => route.fulfill({ status: 404 }));
  await page.route("**/items/*/display", (route) => route.fulfill({ status: 404 }));

  await page.goto(`/items/${groupId}`);
  await expect(page.getByText("1 of 3")).toBeVisible();
  await page.keyboard.press("e");
  const rows = page.getByRole("list", { name: "Images in the group" }).getByRole("listitem");
  await expect(rows).toHaveCount(3);

  await expect(rows.nth(0).getByRole("button", { pressed: true })).toBeVisible();
  await page.keyboard.press("Shift+ArrowRight");
  await expect(rows.nth(1).getByRole("button", { pressed: true })).toBeVisible();
  await page.getByRole("button", { name: "Move image 2 earlier" }).click();
  await expect(rows.nth(0).getByRole("button", { pressed: true })).toBeVisible();

  await page.getByRole("button", { name: "Remove image 1 from the group" }).click();
  await expect(rows).toHaveCount(2);

  await page.keyboard.press("Shift+U");
  await page.getByRole("button", { name: "Ungroup", exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  const response = await page.goto(`/items/${groupId}`);
  expect(response?.status()).toBe(404);
});
