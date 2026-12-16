import { describe, expect, it, vi } from "vite-plus/test";

const createInvite = vi.fn<(adapter: unknown, userId: string) => Promise<unknown>>();
vi.mock("../../lib/server/auth", () => ({ getAuthAdapter: async () => ({}) }));
const listInvites = vi.fn<(adapter: unknown, userId: string) => Promise<unknown>>();
const revokeInvite =
  vi.fn<(adapter: unknown, userId: string, id: string) => Promise<"ok" | "missing">>();
vi.mock("../../lib/server/auth/registration", () => ({
  createInvite: (adapter: unknown, userId: string) => createInvite(adapter, userId),
  listInvites: (adapter: unknown, userId: string) => listInvites(adapter, userId),
  revokeInvite: (adapter: unknown, userId: string, id: string) => revokeInvite(adapter, userId, id),
}));

const { actions, load } = await import("./+page.server");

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

const revoke = (user: unknown, id?: string) => {
  const body = new FormData();
  if (id !== undefined) body.set("id", id);
  return actions.revoke({
    locals: { user },
    request: new Request("https://x.test", { method: "POST", body }),
  } as never);
};

describe("invites load", () => {
  it("rejects signed-out requests", async () => {
    await expect(load({ locals: { user: null } } as never)).rejects.toMatchObject({ status: 401 });
    expect(listInvites).not.toHaveBeenCalled();
  });

  it("lists only the signed-in user's invites", async () => {
    listInvites.mockResolvedValue([{ id: "i1" }]);
    expect(await load({ locals: { user: { id: "u1" } } } as never)).toEqual({
      invites: [{ id: "i1" }],
    });
    expect(listInvites).toHaveBeenCalledWith({}, "u1");
  });
});

describe("revoke action", () => {
  it("rejects signed-out requests without revoking", async () => {
    await expect(revoke(null, "i1")).rejects.toMatchObject({ status: 401 });
    expect(revokeInvite).not.toHaveBeenCalled();
  });

  it("revokes an invite for its creator", async () => {
    revokeInvite.mockResolvedValue("ok");
    expect(await revoke({ id: "u1" }, "i1")).toEqual({ revoked: "i1" });
    expect(revokeInvite).toHaveBeenCalledWith({}, "u1", "i1");
  });

  it("answers 404 for another user's or unknown invite", async () => {
    revokeInvite.mockResolvedValue("missing");
    await expect(revoke({ id: "u2" }, "i1")).rejects.toMatchObject({ status: 404 });
  });

  it("answers 400 when no invite id is sent", async () => {
    await expect(revoke({ id: "u1" })).rejects.toMatchObject({ status: 400 });
  });
});
