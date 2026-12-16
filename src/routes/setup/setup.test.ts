import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../lib/server/test-env";

const isSignupOpen = vi.fn<(adapter: unknown, token?: string) => Promise<boolean>>();
vi.mock("../../lib/server/auth", () => ({ getAuthAdapter: async () => ({}) }));
vi.mock("../../lib/server/auth/registration", () => ({
  isSignupOpen: (adapter: unknown, token?: string) => isSignupOpen(adapter, token),
}));

const { load } = await import("./+page.server");

const setHeaders = vi.fn<(headers: Record<string, string>) => void>();

const run = (user: unknown, search = "") =>
  load({
    locals: { user },
    url: new URL(`http://localhost/setup${search}`),
    setHeaders,
  } as never) as Promise<{
    open: boolean;
    invite?: string;
    passwordAuth: boolean;
  }>;

describe("/setup load", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  it("reports signup open for the first user", async () => {
    isSignupOpen.mockResolvedValue(true);
    expect(await run(null)).toEqual({ open: true, invite: undefined, passwordAuth: true });
  });

  it("passes the invite token through and reports closed signup", async () => {
    isSignupOpen.mockResolvedValue(false);
    expect(await run(null, "?invite=abc")).toEqual({
      open: false,
      invite: "abc",
      passwordAuth: true,
    });
    expect(isSignupOpen).toHaveBeenLastCalledWith({}, "abc");
  });

  it("sends no referrer, so the invite token cannot leak", async () => {
    isSignupOpen.mockResolvedValue(true);
    await run(null, "?invite=abc");
    expect(setHeaders).toHaveBeenCalledWith({ "referrer-policy": "no-referrer" });
  });

  it("tells the page whether password sign-up is available", async () => {
    isSignupOpen.mockResolvedValue(true);
    stubConfigEnv({ PASSWORD_AUTH: "off" });
    expect((await run(null)).passwordAuth).toBe(false);
  });

  it("sends signed-in users home", async () => {
    await expect(run({ id: "u" })).rejects.toMatchObject({ status: 303, location: "/" });
  });
});
