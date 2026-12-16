import { beforeEach, describe, expect, it, vi } from "vite-plus/test";

const createInvite = vi.fn<(adapter: unknown, userId: string) => Promise<unknown>>();
const limitError = vi.hoisted(() => ({
  InviteLimitError: class InviteLimitError extends Error {},
}));
const assertInviteCapacity =
  vi.fn<(adapter: unknown, userId: string, max: number) => Promise<void>>();
vi.mock("../../lib/server/db", () => ({ db: {} }));
vi.mock("../../lib/server/auth", () => ({ getAuthAdapter: async () => ({}) }));
const listInvites = vi.fn<(adapter: unknown, userId: string) => Promise<unknown>>();
const findInvite = vi.fn<(adapter: unknown, id: string) => Promise<{ createdBy: string } | null>>();
const revokeInvite = vi.fn<(adapter: unknown, id: string) => Promise<void>>();
vi.mock("../../lib/server/auth/registration", () => ({
  InviteLimitError: limitError.InviteLimitError,
  assertInviteCapacity: (adapter: unknown, userId: string, max: number) =>
    assertInviteCapacity(adapter, userId, max),
  createInvite: (adapter: unknown, userId: string) => createInvite(adapter, userId),
  listInvites: (adapter: unknown, userId: string) => listInvites(adapter, userId),
  findInvite: (adapter: unknown, id: string) => findInvite(adapter, id),
  revokeInvite: (adapter: unknown, id: string) => revokeInvite(adapter, id),
}));

const { stubConfigEnv } = await import("../../lib/server/test-env");
stubConfigEnv({ MAX_PENDING_INVITES: "3" });
const { actions, load } = await import("./+page.server");

const run = (user: unknown) =>
  actions.create({
    locals: { user },
    url: new URL("https://magpie.example/invites"),
  } as never);

describe("invites action", () => {
  it("rejects signed-out requests without creating an invite", async () => {
    await expect(run(null)).rejects.toMatchObject({ status: 401 });
    expect(createInvite).not.toHaveBeenCalled();
  });

  it("refuses a session that came from a one-time link, so it cannot mint new accounts", async () => {
    await expect(
      actions.create({
        locals: { user: { id: "u1" }, restricted: true },
        url: new URL("https://magpie.example/invites"),
      } as never),
    ).rejects.toMatchObject({ status: 403 });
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
    expect(assertInviteCapacity).toHaveBeenCalledWith({}, "u1", 3);
  });

  it("refuses to create an invite once the pending limit is reached", async () => {
    createInvite.mockClear();
    assertInviteCapacity.mockRejectedValueOnce(new limitError.InviteLimitError("Too many"));
    const result = await run({ id: "u1" });
    expect(result).toMatchObject({ status: 429, data: { message: "Too many" } });
    expect(createInvite).not.toHaveBeenCalled();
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

  it("lists the invites of the signed-in user only", async () => {
    listInvites.mockResolvedValue([{ id: "i1" }]);
    expect(await load({ locals: { user: { id: "u1" } } } as never)).toEqual({
      invites: [{ id: "i1" }],
    });
    expect(listInvites).toHaveBeenCalledWith({}, "u1");
  });
});

describe("revoke action", () => {
  beforeEach(() => {
    findInvite.mockReset();
    revokeInvite.mockReset();
  });

  it("rejects signed-out requests without revoking", async () => {
    await expect(revoke(null, "i1")).rejects.toMatchObject({ status: 401 });
    expect(revokeInvite).not.toHaveBeenCalled();
  });

  it("revokes an invite for its creator", async () => {
    findInvite.mockResolvedValue({ createdBy: "u1" });
    expect(await revoke({ id: "u1" }, "i1")).toEqual({ revoked: "i1" });
    expect(revokeInvite).toHaveBeenCalledWith({}, "i1");
  });

  it("answers 404 for another user's invite without revoking it", async () => {
    findInvite.mockResolvedValue({ createdBy: "u1" });
    await expect(revoke({ id: "u2" }, "i1")).rejects.toMatchObject({ status: 404 });
    expect(revokeInvite).not.toHaveBeenCalled();
  });

  it("answers 404 for an unknown invite", async () => {
    findInvite.mockResolvedValue(null);
    await expect(revoke({ id: "u1" }, "nope")).rejects.toMatchObject({ status: 404 });
    expect(revokeInvite).not.toHaveBeenCalled();
  });

  it("answers 400 when no invite id is sent", async () => {
    await expect(revoke({ id: "u1" })).rejects.toMatchObject({ status: 400 });
  });
});
