import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../lib/server/test-env";
import { setupAuth } from "../../lib/server/auth/test-helpers";
import { createTestDb } from "../../lib/server/db/test-helpers";
import { user } from "../../lib/server/db/schema";
import { redeemDeviceLink } from "../../lib/server/auth/device-links";

const testDb = await createTestDb();
await testDb.insert(user).values({ id: "u", name: "U", email: "u@example.com" });
await testDb.insert(user).values({ id: "v", name: "V", email: "v@example.com" });
vi.mock("../../lib/server/db", () => ({ db: testDb }));
const authEnv = await setupAuth();
vi.mock("../../lib/server/auth", () => ({
  auth: { api: { listPasskeys: async () => [] } },
  getAuthAdapter: async () => authEnv.adapter,
}));

const { actions, load } = await import("./+page.server");

const create = (userId: string | null, restricted = false, sessionCreatedAt = new Date()) =>
  actions.createDeviceLink({
    locals: { user: userId ? { id: userId } : null, restricted, sessionCreatedAt },
    url: new URL("https://evil.example/settings"),
  } as never) as Promise<{ deviceLink: { url: string; expiresAt: string } }>;

const revoke = (userId: string | null, id: unknown) =>
  actions.revokeDeviceLink({
    locals: { user: userId ? { id: userId } : null },
    request: new Request("http://x/settings", {
      method: "POST",
      body: new URLSearchParams(id === undefined ? [] : [["id", String(id)]]),
    }),
  } as never);

const loadLinks = (userId: string) =>
  (
    load({
      locals: { user: { id: userId }, getTheme: async () => "device" },
      request: new Request("http://x/settings"),
    } as never) as Promise<{ deviceLinks: { id: string; expiresAt: string }[] }>
  ).then((data) => data.deviceLinks);

describe("settings device links", () => {
  beforeEach(() => stubConfigEnv({ ORIGIN: "https://magpie.example" }));
  afterEach(() => vi.unstubAllEnvs());

  it("creates a link that signs the owner in once", async () => {
    const { deviceLink } = await create("u");
    const token = deviceLink.url.split("/device-link/")[1];
    expect(deviceLink.url.startsWith("https://magpie.example/device-link/")).toBe(true);
    expect(deviceLink.url).not.toContain("evil");
    expect(token).toHaveLength(43);
    expect(await loadLinks("u")).toHaveLength(1);
    expect(await redeemDeviceLink(testDb as never, token)).toBe("u");
    expect(await loadLinks("u")).toHaveLength(0);
  });

  it("revokes an owned link", async () => {
    await create("u");
    const [link] = await loadLinks("u");
    await expect(revoke("u", link.id)).resolves.toEqual({ revokedDeviceLink: link.id });
    expect(await loadLinks("u")).toEqual([]);
  });

  it("does not show or revoke another user's link", async () => {
    await create("u");
    const [link] = await loadLinks("u");
    expect(await loadLinks("v")).toEqual([]);
    await expect(revoke("v", link.id)).rejects.toMatchObject({ status: 404 });
    expect(await loadLinks("u")).toHaveLength(1);
  });

  it("does not let a one-time link session create more links or sign everything out", async () => {
    const before = (await loadLinks("u")).length;
    await expect(create("u", true)).rejects.toMatchObject({ status: 403 });
    await expect(
      actions.signOutEverywhere({
        locals: { user: { id: "u" }, restricted: true },
        request: new Request("http://x/settings", { method: "POST", body: new FormData() }),
      } as never),
    ).rejects.toMatchObject({ status: 403 });
    expect(await loadLinks("u")).toHaveLength(before);
  });

  it("rejects missing, unknown and signed-out requests", async () => {
    await expect(revoke("u", undefined)).rejects.toMatchObject({ status: 404 });
    await expect(revoke("u", "nope")).rejects.toMatchObject({ status: 404 });
    await expect(create(null)).rejects.toMatchObject({ status: 401 });
    await expect(revoke(null, "x")).rejects.toMatchObject({ status: 401 });
  });

  it("needs a recent sign-in to create a link", async () => {
    const before = (await loadLinks("u")).length;
    const stale = new Date(Date.now() - 11 * 60_000);
    await expect(create("u", false, stale)).rejects.toMatchObject({ status: 403 });
    await expect(create("u", false, null as never)).rejects.toMatchObject({ status: 403 });
    expect(await loadLinks("u")).toHaveLength(before);
  });

  it("stops at the pending link cap and frees a slot when one is revoked", async () => {
    stubConfigEnv({ ORIGIN: "https://magpie.example", MAX_PENDING_DEVICE_LINKS: "2" });
    for (const link of await loadLinks("v")) await revoke("v", link.id);
    await create("v");
    await create("v");
    const refused = (await create("v")) as unknown as { status: number; data: { message: string } };
    expect(refused.status).toBe(429);
    expect(refused.data.message).toContain("2 unused sign-in links");
    expect(await loadLinks("v")).toHaveLength(2);
    await expect(create("u")).resolves.toHaveProperty("deviceLink");
    const [link] = await loadLinks("v");
    await revoke("v", link.id);
    await expect(create("v")).resolves.toHaveProperty("deviceLink");
  });
});
