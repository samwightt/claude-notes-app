import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../lib/server/test-env";

const listPasskeys = vi.hoisted(() => vi.fn<(arg: unknown) => Promise<unknown[]>>());
vi.mock("../../lib/server/auth", () => ({
  auth: { api: { listPasskeys } },
  getAuthAdapter: async () => ({ findMany: async () => [], findOne: async () => null }),
}));
vi.mock("../../lib/server/db", () => ({ db: {} }));
vi.mock("../../lib/server/library", () => ({
  library: () => ({ usage: async () => ({ totalBytes: 0 }) }),
}));
vi.mock("../../lib/server/auth/device-links", () => ({
  listDeviceLinks: async () => [],
  issueDeviceLink: async () => ({}),
  revokeDeviceLink: async () => false,
}));
vi.mock("../../lib/server/auth/sign-in-activity", () => ({ listSignInActivity: async () => [] }));

const { load } = await import("./+page.server");

const run = (user: unknown) =>
  load({
    locals: { user, getTheme: async () => "device" },
    request: new Request("http://x/settings"),
  } as never) as Promise<{
    passkeys: unknown[];
  }>;

describe("settings load", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  it("rejects signed-out requests without listing passkeys", async () => {
    await expect(run(null)).rejects.toMatchObject({ status: 401 });
    expect(listPasskeys).not.toHaveBeenCalled();
  });

  it("returns only display fields, oldest first", async () => {
    listPasskeys.mockResolvedValue([
      {
        id: "b",
        name: "Phone",
        createdAt: new Date("2026-02-01"),
        deviceType: "multiDevice",
        backedUp: true,
        publicKey: "secret",
        credentialID: "c",
      },
      {
        id: "a",
        name: null,
        createdAt: new Date("2026-01-01"),
        deviceType: "singleDevice",
        backedUp: false,
        publicKey: "secret",
        credentialID: "d",
      },
    ]);
    const { passkeys } = await run({ id: "u1" });
    expect(passkeys).toEqual([
      {
        id: "a",
        name: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        deviceType: "singleDevice",
        backedUp: false,
      },
      {
        id: "b",
        name: "Phone",
        createdAt: "2026-02-01T00:00:00.000Z",
        deviceType: "multiDevice",
        backedUp: true,
      },
    ]);
  });
});
