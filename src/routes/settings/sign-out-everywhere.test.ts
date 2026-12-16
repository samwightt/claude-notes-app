import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { setupAuth } from "../../lib/server/auth/test-helpers";
import { stubConfigEnv } from "../../lib/server/test-env";
import { recordSignIn } from "../../lib/server/auth/sign-in-activity";

const env = await setupAuth();
await env.addUser("u1");
await env.addUser("u2");
vi.mock("../../lib/server/db", () => ({ db: env.db }));
vi.mock("../../lib/server/auth", () => ({
  auth: env.auth,
  getAuthAdapter: async () => env.adapter,
}));

const { actions, load } = await import("./+page.server");

const sessions = (userId: string) =>
  env.adapter.count({ model: "session", where: [{ field: "userId", value: userId }] });

const run = async (userId: string | null, headers: Headers, includeCurrent = false) => {
  const body = new FormData();
  if (includeCurrent) body.set("includeCurrent", "on");
  return actions.signOutEverywhere({
    locals: { user: userId ? { id: userId } : null },
    request: new Request("http://x/settings?/signOutEverywhere", { method: "POST", body, headers }),
  } as never);
};

describe("sign out everywhere", () => {
  it("revokes the user's other sessions and keeps the current one", async () => {
    const current = await env.headersFor("u1");
    await env.headersFor("u1");
    await env.headersFor("u1");
    await env.headersFor("u2");
    expect(await sessions("u1")).toBe(3);
    expect(await run("u1", current)).toEqual({ signedOutElsewhere: true });
    expect(await sessions("u1")).toBe(1);
    expect(await sessions("u2")).toBe(1);
  });

  it("revokes the current session too and sends the user to sign in", async () => {
    const current = await env.headersFor("u1");
    await expect(run("u1", current, true)).rejects.toMatchObject({
      status: 303,
      location: "/login",
    });
    expect(await sessions("u1")).toBe(0);
    expect(await sessions("u2")).toBe(1);
  });

  it("rejects signed-out requests and leaves sessions alone", async () => {
    const other = await env.headersFor("u2");
    await expect(run(null, other)).rejects.toMatchObject({ status: 401 });
    expect(await sessions("u2")).toBe(2);
  });
});

describe("settings load activity", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  const loadFor = async (userId: string | null) =>
    load({
      locals: { user: userId ? { id: userId } : null, getTheme: async () => "device" },
      request: new Request("http://x/settings", {
        headers: userId ? await env.headersFor(userId) : undefined,
      }),
    } as never) as Promise<{ activity: { device: string; success: boolean }[] }>;

  it("returns only the signed-in user's activity", async () => {
    await recordSignIn(env.db, "u1", { method: "passkey", success: true });
    await recordSignIn(env.db, "u2", { method: "password", success: false });
    const mine = (await loadFor("u1")).activity;
    expect(mine).toHaveLength(1);
    expect(mine[0].success).toBe(true);
    expect((await loadFor("u2")).activity.map((e) => e.success)).toEqual([false]);
  });

  it("rejects signed-out requests", async () => {
    await expect(loadFor(null)).rejects.toMatchObject({ status: 401 });
  });
});
