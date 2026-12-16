import { describe, expect, it, vi } from "vite-plus/test";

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
  }>;

describe("/setup load", () => {
  it("reports signup open for the first user", async () => {
    isSignupOpen.mockResolvedValue(true);
    expect(await run(null)).toEqual({ open: true, invite: undefined });
  });

  it("passes the invite token through and reports closed signup", async () => {
    isSignupOpen.mockResolvedValue(false);
    expect(await run(null, "?invite=abc")).toEqual({ open: false, invite: "abc" });
    expect(isSignupOpen).toHaveBeenLastCalledWith({}, "abc");
  });

  it("sends no referrer, so the invite token cannot leak", async () => {
    isSignupOpen.mockResolvedValue(true);
    await run(null, "?invite=abc");
    expect(setHeaders).toHaveBeenCalledWith({ "referrer-policy": "no-referrer" });
  });

  it("sends signed-in users home", async () => {
    await expect(run({ id: "u" })).rejects.toMatchObject({ status: 303, location: "/" });
  });
});
