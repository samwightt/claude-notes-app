import { expect, type Page } from "@playwright/test";

export async function resetUsers() {
  const res = await fetch("http://127.0.0.1:5434/reset-users", { method: "POST" });
  if (!res.ok) throw new Error(`Could not reset users: ${res.status}`);
}

export async function seedImages(count: number) {
  const res = await fetch(`http://127.0.0.1:5434/seed-images?count=${count}`, { method: "POST" });
  if (!res.ok) throw new Error(`Could not seed images: ${res.status}`);
}

export async function addAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  return { cdp, authenticatorId };
}

export async function replaceAuthenticator(
  page: Page,
  previous: Awaited<ReturnType<typeof addAuthenticator>>,
) {
  await previous.cdp.send("WebAuthn.removeVirtualAuthenticator", {
    authenticatorId: previous.authenticatorId,
  });
  return addAuthenticator(page);
}

export async function createAccount(page: Page, name: string, path = "/setup") {
  await page.goto(path);
  await page.getByLabel("Name").fill(name);
  await page.getByRole("button", { name: "Create with passkey" }).click();
  await expect(page.getByText("Nothing saved yet.")).toBeVisible();
}
