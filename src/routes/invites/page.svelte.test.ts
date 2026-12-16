import { page } from "vite-plus/test/browser";
import { describe, expect, it } from "vite-plus/test";
import { render } from "vitest-browser-svelte";
import { registry } from "#lib/actions/registry.js";
import Page from "./+page.svelte";

const data = (invites: InviteRow[]) => ({
  theme: "device" as const,
  shortcuts: {},
  signedIn: true,
  account: null,
  invites,
});

type InviteRow = {
  id: string;
  status: "pending" | "used" | "expired" | "revoked";
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  usedByName: string | null;
};

const link = "https://example.test/invite/abc";

describe("invites page", () => {
  it("offers to create a link and shows nothing else before one exists", async () => {
    render(Page, { props: { form: null, data: data([]) } });
    await expect.element(page.getByRole("button", { name: "Create invite link" })).toBeVisible();
    await expect.element(page.getByRole("textbox")).not.toBeInTheDocument();
    await expect.element(page.getByText(/not shown again/)).not.toBeInTheDocument();
  });

  it("shows the link and the not-shown-again note once the action returns it", async () => {
    render(Page, {
      props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" }, data: data([]) },
    });
    await expect.element(page.getByText(/not shown again/)).toBeVisible();
    await expect.element(page.getByRole("textbox")).toHaveClass("block-input");
    await expect.element(page.getByRole("textbox")).toHaveValue(link);
  });

  it("makes the link read-only", async () => {
    render(Page, {
      props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" }, data: data([]) },
    });
    await expect.element(page.getByRole("textbox")).toHaveAttribute("readonly");
  });

  it("selects the whole link when focused", async () => {
    render(Page, {
      props: { form: { link, expiresAt: "2026-12-23T00:00:00Z" }, data: data([]) },
    });
    const input = page.getByRole("textbox").element() as HTMLInputElement;
    input.focus();
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe(link.length);
  });

  describe("invite list", () => {
    const at = new Date("2026-12-16T10:00:00Z");
    const invites: InviteRow[] = [
      { id: "a", status: "pending", createdAt: at, expiresAt: at, usedAt: null, usedByName: null },
      { id: "b", status: "used", createdAt: at, expiresAt: at, usedAt: at, usedByName: "Robin" },
      { id: "c", status: "revoked", createdAt: at, expiresAt: at, usedAt: null, usedByName: null },
    ];

    it("shows each invite's status and who used it", async () => {
      render(Page, { props: { form: null, data: data(invites) } });
      await expect.element(page.getByRole("cell", { name: "pending" })).toBeVisible();
      await expect.element(page.getByRole("cell", { name: "used", exact: true })).toBeVisible();
      await expect.element(page.getByRole("cell", { name: "revoked" })).toBeVisible();
      await expect.element(page.getByRole("cell", { name: "Robin" })).toBeVisible();
    });

    it("offers revoke only on pending invites", async () => {
      render(Page, { props: { form: null, data: data(invites) } });
      await expect.element(page.getByRole("button", { name: "Revoke" })).toBeVisible();
      expect(page.getByRole("button", { name: "Revoke" }).elements()).toHaveLength(1);
    });

    it("says so when there are no invites", async () => {
      render(Page, { props: { form: null, data: data([]) } });
      await expect.element(page.getByText("No invites yet.")).toBeVisible();
    });

    it("moves the selection with the next and previous actions", async () => {
      render(Page, { props: { form: null, data: data(invites) } });
      const run = (id: string) =>
        registry
          .list()
          .find((a) => a.id === id)!
          .run();
      const selectedRow = () => document.querySelector("tr.selected")?.textContent ?? "";
      expect(selectedRow()).toContain("pending");
      run("invites.next");
      await expect.poll(selectedRow).toContain("Robin");
      run("invites.previous");
      await expect.poll(selectedRow).toContain("pending");
    });

    it("registers arrow and vim keys to move the selection", async () => {
      render(Page, { props: { form: null, data: data(invites) } });
      const ids = registry.list().map((a) => a.id);
      expect(ids).toEqual(
        expect.arrayContaining(["invites.next", "invites.previous", "invites.revoke"]),
      );
    });
  });
});
