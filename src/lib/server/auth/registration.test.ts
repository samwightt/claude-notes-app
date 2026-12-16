import type { DBAdapter } from "better-auth";
import { describe, expect, it } from "vite-plus/test";
import { inviteHeader } from "../../auth-context";
import { createTestDb } from "../db/test-helpers";
import { afterRegistration, createAuth } from "./create-auth";
import {
  assertInviteCapacity,
  completeRegistration,
  InviteLimitError,
  createInvite,
  hashToken,
  inviteTtlMs,
  inviteFromHeaders,
  isSignupOpen,
  listInvites,
  findInvite,
  revokeInvite,
  parseContext,
  resolveNewUser,
  setupGateFrom,
  setupTokenAccepted,
} from "./registration";

async function setup() {
  const db = await createTestDb();
  const auth = createAuth({
    db: db as never,
    baseURL: "http://localhost",
    secret: "test-secret-test-secret-test-secret-1234",
  });
  const adapter = (await auth.$context).adapter as unknown as DBAdapter;
  return { adapter };
}

const ctx = (name: string) => JSON.stringify({ name });
const userCount = (adapter: DBAdapter) => adapter.count({ model: "user" });

async function register(adapter: DBAdapter, name: string, invite?: string) {
  const user = await resolveNewUser(adapter, ctx(name), invite);
  await completeRegistration(adapter, user, ctx(name), invite);
  return user;
}

describe("parseContext", () => {
  it("reads a trimmed name and ignores any invite in the context", () => {
    expect(parseContext(ctx("  Alice "))).toEqual({ name: "Alice" });
    expect(parseContext(JSON.stringify({ name: "Alice", invite: "tok" }))).toEqual({
      name: "Alice",
    });
  });

  it("rejects missing, malformed and blank contexts", () => {
    for (const raw of [null, undefined, "", "not json", "null", ctx("   "), '{"name":5}']) {
      expect(() => parseContext(raw)).toThrow(/Missing registration details|Enter a name/);
    }
  });

  it("rejects absurdly long names", () => {
    expect(() => parseContext(ctx("x".repeat(101)))).toThrow("Enter a name");
  });
});

describe("first user", () => {
  it("can sign up with no invite and no existing users", async () => {
    const { adapter } = await setup();
    expect(await isSignupOpen(adapter)).toBe(true);
    const user = await register(adapter, "Alice");
    expect(await userCount(adapter)).toBe(1);
    expect(
      await adapter.findOne({ model: "user", where: [{ field: "id", value: user.id }] }),
    ).toMatchObject({ name: "Alice", email: `${user.id}@magpie.invalid` });
  });

  it("gets a server-generated id, never one supplied by the client", async () => {
    const { adapter } = await setup();
    const withClientId = JSON.stringify({ name: "Alice", id: "attacker-id" });
    const user = await resolveNewUser(adapter, withClientId);
    expect(user.id).not.toBe("attacker-id");
    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("closed signup", () => {
  it("refuses anyone once a user exists", async () => {
    const { adapter } = await setup();
    await register(adapter, "Alice");
    expect(await isSignupOpen(adapter)).toBe(false);
    await expect(resolveNewUser(adapter, ctx("Mallory"))).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(await userCount(adapter)).toBe(1);
  });

  it("refuses to create the user at verification time without an invite", async () => {
    const { adapter } = await setup();
    await register(adapter, "Alice");
    await expect(
      completeRegistration(adapter, { id: "x", name: "Mallory" }, ctx("Mallory")),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await userCount(adapter)).toBe(1);
  });

  it("refuses unknown, expired and already used invites", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");

    await expect(resolveNewUser(adapter, ctx("A"), "bogus")).rejects.toMatchObject({
      statusCode: 403,
    });

    const old = new Date(Date.now() - inviteTtlMs - 1000);
    const expired = await createInvite(adapter, alice.id, old);
    await expect(resolveNewUser(adapter, ctx("B"), expired.token)).rejects.toMatchObject({
      statusCode: 403,
    });

    const { token } = await createInvite(adapter, alice.id);
    await register(adapter, "Friend", token);
    await expect(resolveNewUser(adapter, ctx("C"), token)).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(await userCount(adapter)).toBe(2);
  });
});

describe("invited signup", () => {
  it("lets an invite create exactly one user and records who used it", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const { token } = await createInvite(adapter, alice.id);
    expect(await isSignupOpen(adapter, token)).toBe(true);

    const friend = await register(adapter, "Friend", token);
    expect(await userCount(adapter)).toBe(2);
    const row = await adapter.findOne<{ usedBy: string; usedAt: Date }>({
      model: "invite",
      where: [{ field: "tokenHash", value: hashToken(token) }],
    });
    expect(row?.usedBy).toBe(friend.id);
    expect(row?.usedAt).toBeInstanceOf(Date);
    expect(await isSignupOpen(adapter, token)).toBe(false);
  });

  it("stores only a hash of the token", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const { token } = await createInvite(adapter, alice.id);
    const rows = await adapter.findMany<{ tokenHash: string }>({ model: "invite" });
    expect(rows.map((r) => r.tokenHash)).toContain(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("does not let two registrations claim the same invite", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const { token } = await createInvite(adapter, alice.id);
    const first = await resolveNewUser(adapter, ctx("A"), token);
    const second = await resolveNewUser(adapter, ctx("B"), token);

    await completeRegistration(adapter, first, ctx("A"), token);
    await expect(
      adapter.transaction((tx) => completeRegistration(tx as never, second, ctx("B"), token)),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await userCount(adapter)).toBe(2);
  });
});

describe("abandoned registrations", () => {
  it("leave no user row behind", async () => {
    const { adapter } = await setup();
    await resolveNewUser(adapter, ctx("Alice"));
    await resolveNewUser(adapter, ctx("Alice"));
    expect(await userCount(adapter)).toBe(0);
    expect(await isSignupOpen(adapter)).toBe(true);
  });

  it("leave an invite unused", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const { token } = await createInvite(adapter, alice.id);
    await resolveNewUser(adapter, ctx("Friend"), token);
    expect(await isSignupOpen(adapter, token)).toBe(true);
    expect(await userCount(adapter)).toBe(1);
  });
});

describe("concurrent first registrations", () => {
  it("records the first user in app_setup, not as an invite", async () => {
    const { adapter } = await setup();
    const a = await register(adapter, "A");
    expect(await adapter.findMany({ model: "invite" })).toEqual([]);
    expect(await adapter.findMany({ model: "appSetup" })).toEqual([
      expect.objectContaining({ id: "1", firstUserId: a.id }),
    ]);
  });

  it("rejects a second first-user claim", async () => {
    const { adapter } = await setup();
    const a = await register(adapter, "A");
    await expect(
      adapter.create({
        model: "appSetup",
        data: { id: 1, firstUserId: a.id, claimedAt: new Date() },
        forceAllowId: true,
      }),
    ).rejects.toBeInstanceOf(Error);
  });

  it("reopens signup for a new first user once every user is deleted", async () => {
    const { adapter } = await setup();
    const a = await register(adapter, "A");
    await adapter.delete({ model: "user", where: [{ field: "id", value: a.id }] });
    expect(await isSignupOpen(adapter)).toBe(true);
    const b = await register(adapter, "B");
    expect(await adapter.findMany({ model: "appSetup" })).toEqual([
      expect.objectContaining({ id: "1", firstUserId: b.id }),
    ]);
  });
});

describe("existing users adding a passkey", () => {
  it("does nothing, even without a registration context", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    await expect(completeRegistration(adapter, alice, undefined)).resolves.toBeUndefined();
    expect(await userCount(adapter)).toBe(1);
  });
});

describe("afterRegistration", () => {
  it("refuses registrations that do not create a session", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Alice"));
    await expect(
      afterRegistration({ context: { adapter }, body: {} }, user, ctx("Alice")),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await userCount(adapter)).toBe(0);
  });

  it("creates the first user when a session is requested", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Alice"));
    await afterRegistration(
      { context: { adapter }, body: { createSession: true } },
      user,
      ctx("Alice"),
    );
    expect(await userCount(adapter)).toBe(1);
  });

  it("applies the setup token from the request header to the first user", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Alice"));
    const request = (headers: Headers) => ({
      context: { adapter },
      body: { createSession: true },
      headers,
    });
    await expect(
      afterRegistration(request(new Headers()), user, ctx("Alice"), "operator-setup-token"),
    ).rejects.toMatchObject({ body: { message: "The setup token is missing or wrong." } });
    expect(await userCount(adapter)).toBe(0);
    await afterRegistration(
      request(new Headers({ "x-magpie-setup-token": "operator-setup-token" })),
      user,
      ctx("Alice"),
      "operator-setup-token",
    );
    expect(await userCount(adapter)).toBe(1);
  });

  it("reads the invite from the request header, not the context", async () => {
    const { adapter } = await setup();
    await register(adapter, "Alice");
    const alice = (await adapter.findMany<{ id: string }>({ model: "user" }))[0]!;
    const { token } = await createInvite(adapter, alice.id);
    const user = await resolveNewUser(
      adapter,
      ctx("Bob"),
      inviteFromHeaders(new Headers({ [inviteHeader]: token })),
    );
    await afterRegistration(
      {
        context: { adapter },
        headers: new Headers({ [inviteHeader]: token }),
        body: { createSession: true },
      },
      user,
      ctx("Bob"),
    );
    expect(await userCount(adapter)).toBe(2);
  });

  it("refuses a registration with no invite header", async () => {
    const { adapter } = await setup();
    await register(adapter, "Alice");
    await expect(
      resolveNewUser(adapter, ctx("Bob"), inviteFromHeaders(new Headers())),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
});

describe("inviteFromHeaders", () => {
  it("returns the header value, or undefined when missing or empty", () => {
    expect(inviteFromHeaders(new Headers({ [inviteHeader]: "tok" }))).toBe("tok");
    expect(inviteFromHeaders(new Headers({ [inviteHeader]: "" }))).toBeUndefined();
    expect(inviteFromHeaders(undefined)).toBeUndefined();
  });
});

describe("afterRegistration for existing users", () => {
  it("lets a signed-in user add a passkey without creating a session", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    await expect(
      afterRegistration({ context: { adapter }, body: {} }, alice, undefined),
    ).resolves.toBeUndefined();
    expect(await userCount(adapter)).toBe(1);
  });
});

describe("invite management", () => {
  async function withOwner() {
    const { adapter } = await setup();
    const owner = await register(adapter, "Owner");
    return { adapter, owner };
  }

  it("moves an invite through pending, used, expired and revoked", async () => {
    const { adapter, owner } = await withOwner();
    const used = await createInvite(adapter, owner.id);
    const expiring = await createInvite(
      adapter,
      owner.id,
      new Date(Date.now() - inviteTtlMs - 1000),
    );
    const revoked = await createInvite(adapter, owner.id);
    const pending = await createInvite(adapter, owner.id);
    const invitee = await register(adapter, "Robin", used.token);

    const [usedRow, expiredRow, revokedRow, pendingRow] = await Promise.all(
      [used, expiring, revoked, pending].map(
        async (invite) =>
          (await adapter.findOne<{ id: string }>({
            model: "invite",
            where: [{ field: "tokenHash", value: hashToken(invite.token) }],
          }))!,
      ),
    );
    await revokeInvite(adapter, revokedRow.id);

    const byId = new Map((await listInvites(adapter, owner.id)).map((row) => [row.id, row]));
    expect(byId.get(pendingRow.id)?.status).toBe("pending");
    expect(byId.get(usedRow.id)).toMatchObject({ status: "used", usedByName: "Robin" });
    expect(byId.get(expiredRow.id)?.status).toBe("expired");
    expect(byId.get(revokedRow.id)?.status).toBe("revoked");
    expect(invitee.name).toBe("Robin");
  });

  it("stops a revoked link from working with the closed-signup message", async () => {
    const { adapter, owner } = await withOwner();
    const { token } = await createInvite(adapter, owner.id);
    const [row] = await listInvites(adapter, owner.id);
    expect(await isSignupOpen(adapter, token)).toBe(true);
    await revokeInvite(adapter, row.id);
    expect(await isSignupOpen(adapter, token)).toBe(false);
    await expect(resolveNewUser(adapter, ctx("Late"), token)).rejects.toMatchObject({
      body: { message: "Signup is closed. Ask an existing user for an invite link." },
    });
  });

  it("revokes idempotently and never touches a used invite", async () => {
    const { adapter, owner } = await withOwner();
    const { token } = await createInvite(adapter, owner.id);
    await register(adapter, "Robin", token);
    const [row] = await listInvites(adapter, owner.id);
    await revokeInvite(adapter, row.id);
    expect((await listInvites(adapter, owner.id))[0].status).toBe("used");

    await createInvite(adapter, owner.id);
    const pending = (await listInvites(adapter, owner.id)).find((r) => r.status === "pending")!;
    await revokeInvite(adapter, pending.id);
    const first = await adapter.findOne<{ revokedAt: Date }>({
      model: "invite",
      where: [{ field: "id", value: pending.id }],
    });
    await revokeInvite(adapter, pending.id);
    const second = await adapter.findOne<{ revokedAt: Date }>({
      model: "invite",
      where: [{ field: "id", value: pending.id }],
    });
    expect(second!.revokedAt).toEqual(first!.revokedAt);
  });

  it("leaves an expired invite as expired when revoked", async () => {
    const { adapter, owner } = await withOwner();
    await createInvite(adapter, owner.id, new Date(Date.now() - inviteTtlMs - 1000));
    const [row] = await listInvites(adapter, owner.id);
    await revokeInvite(adapter, row.id);
    expect((await listInvites(adapter, owner.id))[0].status).toBe("expired");
  });

  it("does not list another user's invites and finds invites by id", async () => {
    const { adapter, owner } = await withOwner();
    const { token } = await createInvite(adapter, owner.id);
    const other = await register(adapter, "Other", (await createInvite(adapter, owner.id)).token);
    const [row] = (await listInvites(adapter, owner.id)).filter((r) => r.status === "pending");
    expect(await listInvites(adapter, other.id)).toEqual([]);
    expect(await findInvite(adapter, row.id)).toMatchObject({ createdBy: owner.id });
    expect(await findInvite(adapter, "nope")).toBeNull();
    expect(await isSignupOpen(adapter, token)).toBe(true);
  });
});

describe("setup token", () => {
  const token = "operator-setup-token";
  const gate = (provided?: string) => ({ expected: token, provided });

  it("is accepted when none is configured, whatever is sent", () => {
    expect(setupTokenAccepted({})).toBe(true);
    expect(setupTokenAccepted({ provided: "anything" })).toBe(true);
  });

  it("must match exactly when configured", () => {
    expect(setupTokenAccepted(gate(token))).toBe(true);
    expect(setupTokenAccepted(gate())).toBe(false);
    expect(setupTokenAccepted(gate(""))).toBe(false);
    expect(setupTokenAccepted(gate("operator-setup-toke"))).toBe(false);
    expect(setupTokenAccepted(gate(`${token}x`))).toBe(false);
  });

  it("is read from its header, trimmed", () => {
    const headers = new Headers({ "x-magpie-setup-token": `  ${token} ` });
    expect(setupGateFrom(token, headers)).toEqual({ expected: token, provided: token });
    expect(setupGateFrom(token, new Headers())).toEqual({ expected: token, provided: undefined });
    expect(setupGateFrom(undefined, undefined)).toEqual({
      expected: undefined,
      provided: undefined,
    });
  });

  it("refuses the first account without or with a wrong token, and allows it with the token", async () => {
    const { adapter } = await setup();
    await expect(resolveNewUser(adapter, ctx("Sam"), undefined, gate())).rejects.toMatchObject({
      body: { message: "The setup token is missing or wrong." },
    });
    await expect(
      resolveNewUser(adapter, ctx("Sam"), undefined, gate("nope")),
    ).rejects.toMatchObject({ body: { message: "The setup token is missing or wrong." } });
    expect(await userCount(adapter)).toBe(0);

    const user = await resolveNewUser(adapter, ctx("Sam"), undefined, gate(token));
    await completeRegistration(adapter, user, ctx("Sam"), undefined, {}, gate(token));
    expect(await userCount(adapter)).toBe(1);
  });

  it("is enforced again when the account is created, not only when it is resolved", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Sam"));
    await expect(
      completeRegistration(adapter, user, ctx("Sam"), undefined, {}, gate("nope")),
    ).rejects.toMatchObject({ body: { message: "The setup token is missing or wrong." } });
    expect(await userCount(adapter)).toBe(0);
  });

  it("does not apply to later accounts, which use invites", async () => {
    const { adapter } = await setup();
    const first = await resolveNewUser(adapter, ctx("Sam"), undefined, gate(token));
    await completeRegistration(adapter, first, ctx("Sam"), undefined, {}, gate(token));
    const { token: invite } = await createInvite(adapter, first.id);
    const second = await resolveNewUser(adapter, ctx("Robin"), invite, gate());
    await completeRegistration(adapter, second, ctx("Robin"), invite, {}, gate());
    expect(await userCount(adapter)).toBe(2);
  });
});

describe("assertInviteCapacity", () => {
  it("allows invites below the limit and refuses at it, per user", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const bob = await register(adapter, "Bob", (await createInvite(adapter, alice.id)).token);
    await createInvite(adapter, alice.id);
    await expect(assertInviteCapacity(adapter, alice.id, 2)).resolves.toBeUndefined();
    await createInvite(adapter, alice.id);
    await expect(assertInviteCapacity(adapter, alice.id, 2)).rejects.toBeInstanceOf(
      InviteLimitError,
    );
    await expect(assertInviteCapacity(adapter, bob.id, 2)).resolves.toBeUndefined();
  });

  it("does not count expired invites", async () => {
    const { adapter } = await setup();
    const alice = await register(adapter, "Alice");
    const old = new Date(Date.now() - inviteTtlMs - 1000);
    await createInvite(adapter, alice.id, old);
    await expect(assertInviteCapacity(adapter, alice.id, 1)).resolves.toBeUndefined();
  });
});
