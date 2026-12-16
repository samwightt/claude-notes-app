import type { DBAdapter } from "better-auth";
import { describe, expect, it } from "vite-plus/test";
import { createTestDb } from "../db/test-helpers";
import { afterRegistration, createAuth } from "./create-auth";
import {
  completeRegistration,
  createInvite,
  hashToken,
  inviteTtlMs,
  isSignupOpen,
  parseContext,
  resolveNewUser,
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

const ctx = (name: string, invite?: string) => JSON.stringify({ name, invite });
const userCount = (adapter: DBAdapter) => adapter.count({ model: "user" });

async function register(adapter: DBAdapter, name: string, invite?: string) {
  const user = await resolveNewUser(adapter, ctx(name, invite));
  await completeRegistration(adapter, user, ctx(name, invite));
  return user;
}

describe("parseContext", () => {
  it("reads a trimmed name and an optional invite", () => {
    expect(parseContext(ctx("  Sam ", "tok"))).toEqual({ name: "Sam", invite: "tok" });
    expect(parseContext(ctx("Sam"))).toEqual({ name: "Sam", invite: undefined });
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
    const user = await register(adapter, "Sam");
    expect(await userCount(adapter)).toBe(1);
    expect(
      await adapter.findOne({ model: "user", where: [{ field: "id", value: user.id }] }),
    ).toMatchObject({ name: "Sam", email: `${user.id}@magpie.invalid` });
  });

  it("gets a server-generated id, never one supplied by the client", async () => {
    const { adapter } = await setup();
    const withClientId = JSON.stringify({ name: "Sam", id: "attacker-id" });
    const user = await resolveNewUser(adapter, withClientId);
    expect(user.id).not.toBe("attacker-id");
    expect(user.id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

describe("closed signup", () => {
  it("refuses anyone once a user exists", async () => {
    const { adapter } = await setup();
    await register(adapter, "Sam");
    expect(await isSignupOpen(adapter)).toBe(false);
    await expect(resolveNewUser(adapter, ctx("Mallory"))).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(await userCount(adapter)).toBe(1);
  });

  it("refuses to create the user at verification time without an invite", async () => {
    const { adapter } = await setup();
    await register(adapter, "Sam");
    await expect(
      completeRegistration(adapter, { id: "x", name: "Mallory" }, ctx("Mallory")),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await userCount(adapter)).toBe(1);
  });

  it("refuses unknown, expired and already used invites", async () => {
    const { adapter } = await setup();
    const sam = await register(adapter, "Sam");

    await expect(resolveNewUser(adapter, ctx("A", "bogus"))).rejects.toMatchObject({
      statusCode: 403,
    });

    const old = new Date(Date.now() - inviteTtlMs - 1000);
    const expired = await createInvite(adapter, sam.id, old);
    await expect(resolveNewUser(adapter, ctx("B", expired.token))).rejects.toMatchObject({
      statusCode: 403,
    });

    const { token } = await createInvite(adapter, sam.id);
    await register(adapter, "Friend", token);
    await expect(resolveNewUser(adapter, ctx("C", token))).rejects.toMatchObject({
      statusCode: 403,
    });
    expect(await userCount(adapter)).toBe(2);
  });
});

describe("invited signup", () => {
  it("lets an invite create exactly one user and records who used it", async () => {
    const { adapter } = await setup();
    const sam = await register(adapter, "Sam");
    const { token } = await createInvite(adapter, sam.id);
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
    const sam = await register(adapter, "Sam");
    const { token } = await createInvite(adapter, sam.id);
    const rows = await adapter.findMany<{ tokenHash: string }>({ model: "invite" });
    expect(rows.map((r) => r.tokenHash)).toContain(hashToken(token));
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  it("does not let two registrations claim the same invite", async () => {
    const { adapter } = await setup();
    const sam = await register(adapter, "Sam");
    const { token } = await createInvite(adapter, sam.id);
    const first = await resolveNewUser(adapter, ctx("A", token));
    const second = await resolveNewUser(adapter, ctx("B", token));

    await completeRegistration(adapter, first, ctx("A", token));
    await expect(
      adapter.transaction((tx) => completeRegistration(tx as never, second, ctx("B", token))),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(await userCount(adapter)).toBe(2);
  });
});

describe("abandoned registrations", () => {
  it("leave no user row behind", async () => {
    const { adapter } = await setup();
    await resolveNewUser(adapter, ctx("Sam"));
    await resolveNewUser(adapter, ctx("Sam"));
    expect(await userCount(adapter)).toBe(0);
    expect(await isSignupOpen(adapter)).toBe(true);
  });

  it("leave an invite unused", async () => {
    const { adapter } = await setup();
    const sam = await register(adapter, "Sam");
    const { token } = await createInvite(adapter, sam.id);
    await resolveNewUser(adapter, ctx("Friend", token));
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
    const sam = await register(adapter, "Sam");
    await expect(completeRegistration(adapter, sam, undefined)).resolves.toBeUndefined();
    expect(await userCount(adapter)).toBe(1);
  });
});

describe("afterRegistration", () => {
  it("refuses registrations that do not create a session", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Sam"));
    await expect(
      afterRegistration({ context: { adapter }, body: {} }, user, ctx("Sam")),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await userCount(adapter)).toBe(0);
  });

  it("creates the first user when a session is requested", async () => {
    const { adapter } = await setup();
    const user = await resolveNewUser(adapter, ctx("Sam"));
    await afterRegistration(
      { context: { adapter }, body: { createSession: true } },
      user,
      ctx("Sam"),
    );
    expect(await userCount(adapter)).toBe(1);
  });
});
