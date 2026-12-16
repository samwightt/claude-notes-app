import { describe, expect, it, vi } from "vite-plus/test";
import { createTestDb, createTestUser } from "../../../lib/server/db/test-helpers";
import { issueDeviceLink, redeemDeviceLink } from "../../../lib/server/auth/device-links";

const testDb = await createTestDb();
vi.mock("../../../lib/server/db", () => ({ db: testDb }));
const { load } = await import("./+page.server");
const headers: Record<string, string> = {};
const run = (token: string) =>
  load({
    params: { token },
    setHeaders: (h: Record<string, string>) => Object.assign(headers, h),
  } as never) as Promise<{
    usable: boolean;
  }>;

describe("/device-link/[token] load", () => {
  it("is usable for a pending link and not for a spent, expired or unknown one", async () => {
    await createTestUser(testDb, "u");
    const live = await issueDeviceLink(testDb as never, "u");
    expect((await run(live.token)).usable).toBe(true);
    expect((await run(live.token)).usable).toBe(true);
    await redeemDeviceLink(testDb as never, live.token);
    expect((await run(live.token)).usable).toBe(false);
    const old = await issueDeviceLink(testDb as never, "u", new Date(Date.now() - 3_600_000));
    expect((await run(old.token)).usable).toBe(false);
    expect((await run("nope")).usable).toBe(false);
  });

  it("keeps the token out of referrers and caches", async () => {
    await run("nope");
    expect(headers).toEqual({ "referrer-policy": "no-referrer", "cache-control": "no-store" });
  });

  it("does not consume the link, so a link preview cannot spend it", async () => {
    const { token } = await issueDeviceLink(testDb as never, "u");
    await run(token);
    expect(await redeemDeviceLink(testDb as never, token)).toBe("u");
  });
});
