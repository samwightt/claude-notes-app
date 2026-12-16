import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { stubConfigEnv } from "../../lib/server/test-env";

const hasUsers = vi.fn<(adapter: unknown) => Promise<boolean>>();
const isSignupOpen = vi.fn<(adapter: unknown, token?: string) => Promise<boolean>>();
vi.mock("../../lib/server/auth", () => ({ getAuthAdapter: async () => ({}) }));
vi.mock("../../lib/server/auth/registration", () => ({
  isSignupOpen: (adapter: unknown, token?: string) => isSignupOpen(adapter, token),
  hasUsers: (adapter: unknown) => hasUsers(adapter),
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
    setupTokenRequired: boolean;
  }>;

describe("/setup load", () => {
  beforeEach(() => stubConfigEnv());
  afterEach(() => vi.unstubAllEnvs());

  it("reports signup open for the first user", async () => {
    isSignupOpen.mockResolvedValue(true);
    expect(await run(null)).toEqual({
      open: true,
      invite: undefined,
      passwordAuth: true,
      setupTokenRequired: false,
    });
  });

  it("passes the invite token through and reports closed signup", async () => {
    isSignupOpen.mockResolvedValue(false);
    expect(await run(null, "?invite=abc")).toEqual({
      open: false,
      invite: "abc",
      passwordAuth: true,
      setupTokenRequired: false,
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

  it("requires the setup token only for the first account, and only when one is configured", async () => {
    isSignupOpen.mockResolvedValue(true);
    stubConfigEnv({ SETUP_TOKEN: "operator-setup-token" });
    hasUsers.mockResolvedValue(false);
    expect((await run(null)).setupTokenRequired).toBe(true);
    hasUsers.mockResolvedValue(true);
    expect((await run(null, "?invite=abc")).setupTokenRequired).toBe(false);
    stubConfigEnv({ SETUP_TOKEN: "" });
    hasUsers.mockResolvedValue(false);
    expect((await run(null)).setupTokenRequired).toBe(false);
  });

  it("never sends the token itself to the browser", async () => {
    isSignupOpen.mockResolvedValue(true);
    hasUsers.mockResolvedValue(false);
    stubConfigEnv({ SETUP_TOKEN: "operator-setup-token" });
    expect(JSON.stringify(await run(null))).not.toContain("operator-setup-token");
  });

  it("sends signed-in users home", async () => {
    await expect(run({ id: "u" })).rejects.toMatchObject({ status: 303, location: "/" });
  });
});
