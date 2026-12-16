import { describe, expect, it } from "vite-plus/test";
import { genericSignInError, MAX_PASSWORD_LENGTH } from "../../password-policy";
import { createInvite } from "./registration";
import { setupAuth } from "./test-helpers";

const goodPassword = "correct horse battery";
const ctx = (name: string) => JSON.stringify({ name });

async function setup() {
  const env = await setupAuth({ passwordAuth: true });
  const signIn = (username: string, password: string) =>
    env.auth.api.passwordSignIn({ body: { username, password }, asResponse: true });
  const signUp = (body: Record<string, unknown>, invite?: string) =>
    env.auth.api.passwordSignUp({
      body: body as never,
      headers: invite ? new Headers({ "x-magpie-invite": invite }) : undefined,
      asResponse: true,
    });
  return { ...env, signIn, signUp };
}

const sessionCount = async (adapter: Awaited<ReturnType<typeof setup>>["adapter"], id: string) =>
  adapter.count({ model: "session", where: [{ field: "userId", value: id }] });

describe("password sign-in", () => {
  it("signs in with the right username and password, ignoring username case", async () => {
    const { signIn, addUser, addPassword, adapter } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    const res = await signIn("  Alice ", goodPassword);
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("session_token");
    expect(await sessionCount(adapter, "u1")).toBe(1);
  });

  it("gives the same generic error for an unknown user, a wrong password and a user without a password", async () => {
    const { signIn, addUser, addPassword, adapter } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    await addUser("u2");
    await adapter.update({
      model: "user",
      where: [{ field: "id", value: "u2" }],
      update: { username: "passkeyonly" },
    });
    const bodies = [];
    for (const [name, pass] of [
      ["nobody", goodPassword],
      ["alice", "wrong password!!"],
      ["passkeyonly", goodPassword],
    ]) {
      const res = await signIn(name, pass);
      expect(res.status).toBe(401);
      expect(res.headers.get("set-cookie")).toBeNull();
      bodies.push(await res.json());
    }
    expect(bodies.every((b) => b.message === genericSignInError)).toBe(true);
    expect(await sessionCount(adapter, "u1")).toBe(0);
  });

  it("rejects malformed and oversized input with the same generic error", async () => {
    const { auth, addUser, addPassword } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    for (const body of [
      {},
      { username: 5, password: "x" },
      { username: "alice", password: "x".repeat(MAX_PASSWORD_LENGTH + 1) },
    ]) {
      const res = await auth.api.passwordSignIn({ body: body as never, asResponse: true });
      expect(res.status).toBe(401);
      expect((await res.json()).message).toBe(genericSignInError);
    }
  });

  it("stores a salted scrypt hash, never the password", async () => {
    const { adapter, addUser, addPassword } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    const account = await adapter.findOne<{ password: string }>({
      model: "account",
      where: [{ field: "userId", value: "u1" }],
    });
    expect(account?.password).not.toContain(goodPassword);
    expect(account?.password).toMatch(/^[0-9a-f]{32}:[0-9a-f]{128}$/);
  });

  it("is unavailable when password sign-in is off", async () => {
    const env = await setupAuth();
    const res = await env.auth.api.passwordSignIn({
      body: { username: "a", password: "b" },
      asResponse: true,
    });
    expect(res.status).toBe(404);
  });

  it("does not expose Better Auth's email and password routes", async () => {
    const { auth } = await setup();
    for (const path of ["/sign-in/email", "/sign-up/email", "/request-password-reset"]) {
      const res = await auth.handler(
        new Request(`http://localhost/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost" },
          body: JSON.stringify({ email: "a@magpie.invalid", password: goodPassword, name: "x" }),
        }),
      );
      expect(res.status).toBeGreaterThanOrEqual(400);
    }
  });
});

describe("password sign-up", () => {
  it("creates the first user through the same setup claim as passkeys", async () => {
    const { signUp, adapter } = await setup();
    const res = await signUp({ context: ctx("Alice"), username: "Alice", password: goodPassword });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("session_token");
    const user = await adapter.findOne<{ id: string; username: string; name: string }>({
      model: "user",
      where: [{ field: "name", value: "Alice" }],
    });
    expect(user).toMatchObject({ username: "alice", name: "Alice" });
    const claim = await adapter.findOne<{ firstUserId: string }>({
      model: "appSetup",
      where: [{ field: "id", value: 1 }],
    });
    expect(claim?.firstUserId).toBe(user?.id);
    expect(
      await adapter.count({
        model: "account",
        where: [{ field: "providerId", value: "credential" }],
      }),
    ).toBe(1);
  });

  it("is closed after the first user unless there is a usable invite", async () => {
    const { signUp, adapter, addUser } = await setup();
    await addUser("admin");
    for (const invite of [undefined, "made-up-token"]) {
      const res = await signUp(
        { context: ctx("Bob"), username: "bob", password: goodPassword },
        invite,
      );
      expect(res.status).toBe(403);
    }
    expect(await adapter.count({ model: "user" })).toBe(1);
    expect(await adapter.count({ model: "account" })).toBe(0);
  });

  it("accepts a valid invite once and consumes it", async () => {
    const { signUp, adapter, addUser } = await setup();
    await addUser("admin");
    const { token } = await createInvite(adapter, "admin");
    const first = await signUp(
      { context: ctx("Bob"), username: "bob", password: goodPassword },
      token,
    );
    expect(first.status).toBe(200);
    const second = await signUp(
      { context: ctx("Carol"), username: "carol", password: goodPassword },
      token,
    );
    expect(second.status).toBe(403);
    expect(await adapter.count({ model: "user" })).toBe(2);
  });

  it("rejects short passwords and bad usernames without creating anything", async () => {
    const { signUp, adapter } = await setup();
    for (const [username, password] of [
      ["alice", "short"],
      ["alice", "x".repeat(MAX_PASSWORD_LENGTH + 1)],
      ["a", goodPassword],
      ["has space", goodPassword],
    ]) {
      const res = await signUp({ context: ctx("Alice"), username, password });
      expect(res.status).toBe(400);
    }
    expect(await adapter.count({ model: "user" })).toBe(0);
  });

  it("refuses a taken username and rolls back the invite", async () => {
    const { signUp, adapter, addUser, addPassword } = await setup();
    await addUser("admin");
    await addPassword("admin", "taken", goodPassword);
    const { token } = await createInvite(adapter, "admin");
    const res = await signUp(
      { context: ctx("Bob"), username: "Taken", password: goodPassword },
      token,
    );
    expect(res.status).toBe(400);
    expect(await adapter.count({ model: "user" })).toBe(1);
    const retry = await signUp(
      { context: ctx("Bob"), username: "bob", password: goodPassword },
      token,
    );
    expect(retry.status).toBe(200);
  });

  it("is unavailable when password sign-in is off", async () => {
    const env = await setupAuth();
    const res = await env.auth.api.passwordSignUp({
      body: { context: ctx("Alice"), username: "alice", password: goodPassword } as never,
      asResponse: true,
    });
    expect(res.status).toBe(404);
    expect(await env.adapter.count({ model: "user" })).toBe(0);
  });
});

describe("setting and changing a password", () => {
  it("adds a password and username for a signed-in user, then signs in with it", async () => {
    const { auth, addUser, headersFor, signIn } = await setup();
    await addUser("u1", ["p1"]);
    const res = await auth.api.passwordSet({
      headers: await headersFor("u1"),
      body: { username: "Alice", newPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(200);
    expect((await signIn("alice", goodPassword)).status).toBe(200);
  });

  it("requires a username the first time and refuses one that is taken", async () => {
    const { auth, addUser, addPassword, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    await addPassword("u2", "taken", goodPassword);
    const headers = await headersFor("u1");
    const missing = await auth.api.passwordSet({
      headers,
      body: { newPassword: goodPassword },
      asResponse: true,
    });
    expect(missing.status).toBe(400);
    const taken = await auth.api.passwordSet({
      headers,
      body: { username: "taken", newPassword: goodPassword },
      asResponse: true,
    });
    expect(taken.status).toBe(400);
  });

  it("enforces the minimum length and needs a session", async () => {
    const { auth, addUser, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    const short = await auth.api.passwordSet({
      headers: await headersFor("u1"),
      body: { username: "alice", newPassword: "short" },
      asResponse: true,
    });
    expect(short.status).toBe(400);
    const anonymous = await auth.api.passwordSet({
      body: { username: "alice", newPassword: goodPassword },
      asResponse: true,
    });
    expect(anonymous.status).toBe(401);
  });

  it("changes the password only with the right current one and signs out other sessions", async () => {
    const { auth, adapter, addUser, addPassword, headersFor, signIn } = await setup();
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", goodPassword);
    const current = await headersFor("u1");
    await headersFor("u1");
    expect(await sessionCount(adapter, "u1")).toBe(2);

    const wrong = await auth.api.passwordSet({
      headers: current,
      body: { newPassword: "a brand new password", currentPassword: "not it at all!!" },
      asResponse: true,
    });
    expect(wrong.status).toBe(400);
    expect((await signIn("alice", goodPassword)).status).toBe(200);

    const ok = await auth.api.passwordSet({
      headers: current,
      body: { newPassword: "a brand new password", currentPassword: goodPassword },
      asResponse: true,
    });
    expect(ok.status).toBe(200);
    expect((await signIn("alice", goodPassword)).status).toBe(401);
    expect((await signIn("alice", "a brand new password")).status).toBe(200);
    const sessions = await adapter.findMany({
      model: "session",
      where: [{ field: "userId", value: "u1" }],
    });
    expect(sessions.length).toBe(2);
    const stillValid = await auth.api.getSession({ headers: current });
    expect(stillValid?.user.id).toBe("u1");
  });

  it("is unavailable when password sign-in is off", async () => {
    const env = await setupAuth();
    await env.addUser("u1", ["p1"]);
    const res = await env.auth.api.passwordSet({
      headers: await env.headersFor("u1"),
      body: { username: "alice", newPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(404);
  });
});

describe("removing a password", () => {
  it("removes it when a passkey remains, freeing the username", async () => {
    const { auth, adapter, addUser, addPassword, headersFor, signIn } = await setup();
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", goodPassword);
    const res = await auth.api.passwordRemove({
      headers: await headersFor("u1"),
      body: { currentPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(200);
    expect((await signIn("alice", goodPassword)).status).toBe(401);
    const user = await adapter.findOne<{ username: string | null }>({
      model: "user",
      where: [{ field: "id", value: "u1" }],
    });
    expect(user?.username).toBeNull();
  });

  it("refuses to remove the last sign-in method and keeps the password", async () => {
    const { auth, addUser, addPassword, headersFor, signIn } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    const res = await auth.api.passwordRemove({
      headers: await headersFor("u1"),
      body: { currentPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(400);
    expect((await signIn("alice", goodPassword)).status).toBe(200);
  });

  it("needs the current password", async () => {
    const { auth, addUser, addPassword, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", goodPassword);
    const res = await auth.api.passwordRemove({
      headers: await headersFor("u1"),
      body: { currentPassword: "nope nope nope nope" },
      asResponse: true,
    });
    expect(res.status).toBe(400);
  });

  it("never touches another user's password", async () => {
    const { auth, addUser, addPassword, headersFor, signIn } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    await addPassword("u2", "bob", goodPassword);
    const res = await auth.api.passwordRemove({
      headers: await headersFor("u1"),
      body: { currentPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(400);
    expect((await signIn("bob", goodPassword)).status).toBe(200);
  });
});

describe("rate limits", () => {
  const attempt = (auth: Awaited<ReturnType<typeof setup>>["auth"], path: string, ip: string) =>
    auth.handler(
      new Request(`http://localhost/api/auth${path}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: "http://localhost",
          "x-forwarded-for": ip,
        },
        body: JSON.stringify({ username: "alice", password: "wrong password!!" }),
      }),
    );

  it("blocks the sixth password sign-in in a minute, per client address", async () => {
    const { auth } = await setup();
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await attempt(auth, "/magpie/password/sign-in", "203.0.113.7")).status);
    }
    expect(statuses).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await attempt(auth, "/magpie/password/sign-in", "203.0.113.8")).status).toBe(401);
  });

  it("limits password changes on their own budget", async () => {
    const { auth } = await setup();
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      statuses.push((await attempt(auth, "/magpie/password/set", "203.0.113.9")).status);
    }
    expect(statuses.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
  });
});
