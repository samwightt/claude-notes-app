import { describe, expect, it, vi } from "vite-plus/test";

const createInvite = vi.fn<(adapter: unknown, userId: string) => Promise<unknown>>();
vi.mock("../../lib/server/auth", () => ({ getAuthAdapter: async () => ({}) }));
vi.mock("../../lib/server/auth/registration", () => ({
  createInvite: (adapter: unknown, userId: string) => createInvite(adapter, userId),
}));

const { actions } = await import("./+page.server");

const run = (user: unknown) =>
  actions.default({
    locals: { user },
    url: new URL("https://magpie.example/invites"),
  } as never);

describe("invites action", () => {
  it("rejects signed-out requests without creating an invite", async () => {
    await expect(run(null)).rejects.toMatchObject({ status: 401 });
    expect(createInvite).not.toHaveBeenCalled();
  });

  it("returns a setup link for a signed-in user", async () => {
    const expiresAt = new Date("2030-01-01T00:00:00Z");
    createInvite.mockResolvedValue({ token: "tok123", expiresAt });
    expect(await run({ id: "u1" })).toEqual({
      link: "https://magpie.example/setup?invite=tok123",
      expiresAt: expiresAt.toISOString(),
    });
    expect(createInvite).toHaveBeenCalledWith({}, "u1");
  });
});
