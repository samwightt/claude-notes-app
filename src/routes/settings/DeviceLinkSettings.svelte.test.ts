import { page } from "vite-plus/test/browser";
import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { handleKeydown, registry } from "#lib/actions/registry.js";
import "../../app.css";
import DeviceLinkSettings from "./DeviceLinkSettings.svelte";

vi.mock("$app/forms", () => ({ enhance: () => ({ destroy() {} }) }));

const created = {
  url: "https://magpie.example/device-link/abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOP",
  expiresAt: "2026-12-16T12:10:00.000Z",
};

afterEach(() => vi.unstubAllGlobals());

describe("DeviceLinkSettings", () => {
  it("offers to create a link and shows nothing else at first", async () => {
    render(DeviceLinkSettings, { links: [] });
    await expect.element(page.getByRole("button", { name: "Create sign-in link" })).toBeVisible();
    await expect.element(page.getByText("Outstanding links")).not.toBeInTheDocument();
    await expect.element(page.getByRole("img", { name: /QR code/ })).not.toBeInTheDocument();
  });

  it("shows the new link as a URL and a locally rendered QR code", async () => {
    render(DeviceLinkSettings, { links: [], created });
    await expect.element(page.getByLabelText("Sign-in link")).toHaveValue(created.url);
    const qr = page.getByRole("img", { name: /QR code/ });
    await expect.element(qr).toBeVisible();
    expect(qr.element().querySelector("svg")).not.toBeNull();
    await expect.element(page.getByText("Expires at 12:10 PM UTC. Works once.")).toBeVisible();
  });

  it("copies the link", async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue();
    vi.stubGlobal("navigator", { ...navigator, clipboard: { writeText } });
    render(DeviceLinkSettings, { links: [], created });
    await page.getByRole("button", { name: "Copy link" }).click();
    expect(writeText).toHaveBeenCalledWith(created.url);
  });

  it("lists outstanding links, each with a revoke button", async () => {
    render(DeviceLinkSettings, {
      links: [
        { id: "a", createdAt: "2026-12-16T12:00:00.000Z", expiresAt: "2026-12-16T12:10:00.000Z" },
        { id: "b", createdAt: "2026-12-16T12:02:00.000Z", expiresAt: "2026-12-16T12:12:00.000Z" },
      ],
    });
    await expect.element(page.getByText("Outstanding links")).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Revoke link created 12:00 PM" }))
      .toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Revoke link created 12:02 PM" }))
      .toBeVisible();
  });

  it("registers a keyboard action that creates a link", async () => {
    render(DeviceLinkSettings, { links: [] });
    const action = registry.list().find((a) => a.id === "settings.device-link.create");
    expect(action?.keys).toEqual(["d"]);
    const submit = vi
      .spyOn(HTMLFormElement.prototype, "requestSubmit")
      .mockImplementation(() => {});
    handleKeydown(registry, new KeyboardEvent("keydown", { key: "d", cancelable: true }));
    expect(submit).toHaveBeenCalled();
    submit.mockRestore();
  });
});
