import { describe, expect, it, vi } from "vite-plus/test";
import { passwordThrottle } from "../db/schema";
import { genericSignInError, MAX_PASSWORD_LENGTH } from "../../password-policy";
import { FRESH_SESSION_MS } from "./fresh-session";
import { listSignInActivity } from "./sign-in-activity";
import { createInvite } from "./registration";
import { setupAuth } from "./test-helpers";

const goodPassword = "correct horse battery";
const ctx = (name: string) => JSON.stringify({ name });

async function setup(options: { clientIpHeader?: string } = {}) {
  const env = await setupAuth({ passwordAuth: true, ...options });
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

  it("asks for a fresh sign-in before a first password, and needs none to change one", async () => {
    const { auth, addUser, addPassword, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    const old = { ageMs: FRESH_SESSION_MS + 60_000 };
    const refused = await auth.api.passwordSet({
      headers: await headersFor("u1", old),
      body: { username: "alice", newPassword: goodPassword },
      asResponse: true,
    });
    expect(refused.status).toBe(403);
    await addPassword("u1", "alice", goodPassword);
    const changed = await auth.api.passwordSet({
      headers: await headersFor("u1", old),
      body: { currentPassword: goodPassword, newPassword: "another good password" },
      asResponse: true,
    });
    expect(changed.status).toBe(200);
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

  it("signs out other sessions when the password is removed", async () => {
    const { auth, addUser, addPassword, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", goodPassword);
    const current = await headersFor("u1");
    const other = await headersFor("u1");
    await auth.api.passwordRemove({ headers: current, body: { currentPassword: goodPassword } });
    expect(await auth.api.getSession({ headers: current })).not.toBeNull();
    expect(await auth.api.getSession({ headers: other })).toBeNull();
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
  const attempt = (
    auth: Awaited<ReturnType<typeof setup>>["auth"],
    path: string,
    headers: Record<string, string> = {},
    username = "alice",
  ) =>
    auth.handler(
      new Request(`http://localhost/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost", ...headers },
        body: JSON.stringify({ username, password: "wrong password!!" }),
      }),
    );
  const fromIp = (ip: string) => ({ "x-forwarded-for": ip });
  const signInPath = "/magpie/password/sign-in";

  async function statuses(
    count: number,
    send: (i: number) => ReturnType<typeof attempt>,
  ): Promise<number[]> {
    const out = [];
    for (let i = 0; i < count; i++) out.push((await send(i)).status);
    return out;
  }

  it("blocks the sixth password sign-in in a minute, per client address", async () => {
    const { auth } = await setup();
    const result = await statuses(6, (i) =>
      attempt(auth, signInPath, fromIp("203.0.113.7"), `user${i}`),
    );
    expect(result).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await attempt(auth, signInPath, fromIp("203.0.113.8"))).status).toBe(401);
  });

  it("limits password changes on their own budget", async () => {
    const { auth } = await setup();
    const result = await statuses(6, () =>
      attempt(auth, "/magpie/password/set", fromIp("203.0.113.9")),
    );
    expect(result.slice(0, 5).every((s) => s === 401)).toBe(true);
    expect(result[5]).toBe(429);
  });

  it("puts a multi-valued forwarded header, which a client can forge, into one shared bucket", async () => {
    const { auth } = await setup();
    const result = await statuses(6, (i) =>
      attempt(auth, signInPath, fromIp(`198.51.100.${i}, 203.0.113.${i}`), `user${i}`),
    );
    expect(result).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await attempt(auth, signInPath, fromIp("203.0.113.50, 203.0.113.51"))).status).toBe(
      429,
    );
  });

  it("still limits requests with no usable client address, and an unparsable one", async () => {
    const { auth } = await setup();
    const result = await statuses(6, (i) =>
      attempt(auth, signInPath, i % 2 ? {} : fromIp("not-an-ip"), `user${i}`),
    );
    expect(result).toEqual([401, 401, 401, 401, 401, 429]);
  });

  it("reads the configured header and ignores x-forwarded-for", async () => {
    const { auth } = await setup({ clientIpHeader: "x-real-ip" });
    const spoofed = await statuses(6, (i) =>
      attempt(auth, signInPath, { "x-real-ip": "203.0.113.1", ...fromIp(`192.0.2.${i}`) }, `u${i}`),
    );
    expect(spoofed).toEqual([401, 401, 401, 401, 401, 429]);
    expect((await attempt(auth, signInPath, { "x-real-ip": "203.0.113.2" })).status).toBe(401);
  });

  it("with the header turned off, every request shares one bucket", async () => {
    const { auth } = await setup({ clientIpHeader: "none" });
    const result = await statuses(6, (i) =>
      attempt(auth, signInPath, fromIp(`192.0.2.${i}`), `user${i}`),
    );
    expect(result).toEqual([401, 401, 401, 401, 401, 429]);
  });
});

describe("per-account sign-in throttle", () => {
  const wrong = "wrong password!!";

  async function guess(env: Awaited<ReturnType<typeof setup>>, username: string, n: number) {
    for (let i = 0; i < n; i++) await env.signIn(username, wrong);
  }

  it("locks a username after ten tries from any address, even for the right password", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    await guess(env, "alice", 10);
    const locked = await env.signIn("alice", goodPassword);
    expect(locked.status).toBe(429);
    expect(locked.headers.get("retry-after")).toBe("900");
    expect(locked.headers.get("set-cookie")).toBeNull();
  });

  it("answers an unknown username exactly like a real one", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    await guess(env, "alice", 10);
    await guess(env, "nobody", 10);
    const real = await env.signIn("alice", wrong);
    const fake = await env.signIn("nobody", wrong);
    expect(real.status).toBe(fake.status);
    expect(await real.json()).toEqual(await fake.json());
    expect(real.headers.get("retry-after")).toBe(fake.headers.get("retry-after"));
  });

  it("does not block one user because another user is being guessed", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    await env.addUser("u2");
    await env.addPassword("u2", "bob", goodPassword);
    await guess(env, "alice", 12);
    expect((await env.signIn("bob", goodPassword)).status).toBe(200);
  });

  it("treats username case and padding as one account", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    for (const name of ["alice", "ALICE", " Alice "]) await guess(env, name, 4);
    expect((await env.signIn("alice", goodPassword)).status).toBe(429);
  });

  it("resets the count on a successful sign-in", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    await guess(env, "alice", 9);
    expect((await env.signIn("alice", goodPassword)).status).toBe(200);
    await guess(env, "alice", 9);
    expect((await env.signIn("alice", goodPassword)).status).toBe(200);
  });

  it("lets the user in again once the lockout has passed", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    await guess(env, "alice", 11);
    await env.db.update(passwordThrottle).set({ lockedUntil: Date.now() - 1 });
    expect((await env.signIn("alice", goodPassword)).status).toBe(200);
  });
});

describe("session and password-check helpers", () => {
  it("rejects an over-long current password without hashing it", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    const verify = vi.spyOn((await env.auth.$context).password, "verify");
    const res = await env.auth.api.passwordRemove({
      headers: await env.headersFor("u1"),
      body: { currentPassword: "x".repeat(MAX_PASSWORD_LENGTH + 1) },
      asResponse: true,
    });
    expect(res.status).toBe(400);
    expect(verify).not.toHaveBeenCalled();
  });

  it("gives a browser-session cookie when remember-me is off, and a long one otherwise", async () => {
    const env = await setup();
    await env.addUser("u1");
    await env.addPassword("u1", "alice", goodPassword);
    const session = await env.auth.api.passwordSignIn({
      body: { username: "alice", password: goodPassword, rememberMe: false },
      asResponse: true,
    });
    expect(session.headers.get("set-cookie")).not.toMatch(/max-age/i);
    const remembered = await env.signIn("alice", goodPassword);
    expect(remembered.headers.get("set-cookie")).toMatch(/max-age/i);
  });
});

describe("per-account throttle on current-password checks", () => {
  const wrong = "wrong password!!";
  const next = "a brand new password";

  async function setupUser(id = "u1", username = "alice") {
    const env = await setup();
    await env.addUser(id, [`${id}-p`]);
    await env.addPassword(id, username, goodPassword);
    const headers = await env.headersFor(id);
    const change = (password: string, h = headers) =>
      env.auth.api.passwordSet({
        headers: h,
        body: { newPassword: next, currentPassword: password },
        asResponse: true,
      });
    const remove = (password: string, h = headers) =>
      env.auth.api.passwordRemove({
        headers: h,
        body: { currentPassword: password },
        asResponse: true,
      });
    return { ...env, headers, change, remove };
  }

  it.each(["change", "remove"] as const)(
    "locks %s after ten wrong passwords, even for the right one",
    async (action) => {
      const env = await setupUser();
      for (let i = 0; i < 10; i++) expect((await env[action](wrong)).status).toBe(400);
      const locked = await env[action](goodPassword);
      expect(locked.status).toBe(429);
      expect(locked.headers.get("retry-after")).toBe("900");
    },
  );

  it("shares one budget between set and remove", async () => {
    const env = await setupUser();
    for (let i = 0; i < 5; i++) await env.change(wrong);
    for (let i = 0; i < 5; i++) await env.remove(wrong);
    expect((await env.change(goodPassword)).status).toBe(429);
    expect((await env.remove(goodPassword)).status).toBe(429);
  });

  it("resets the count on a correct password", async () => {
    const env = await setupUser();
    for (let i = 0; i < 9; i++) await env.change(wrong);
    expect((await env.change(goodPassword)).status).toBe(200);
    for (let i = 0; i < 9; i++) await env.change(wrong);
    expect((await env.change(next)).status).toBe(200);
  });

  it("does not affect another user or the username's sign-in throttle", async () => {
    const env = await setupUser();
    await env.addUser("u2", ["u2-p"]);
    await env.addPassword("u2", "bob", goodPassword);
    const other = await env.headersFor("u2");
    for (let i = 0; i < 10; i++) await env.change(wrong);
    expect((await env.change(goodPassword)).status).toBe(429);
    expect((await env.change(goodPassword, other)).status).toBe(200);
    expect((await env.signIn("alice", goodPassword)).status).toBe(200);
    const keys = (await env.db.select().from(passwordThrottle)).map((row) => row.key);
    expect(keys).toContain("user:u1");
  });

  it("cannot be spent by signing in with a username shaped like the key", async () => {
    const env = await setupUser();
    for (let i = 0; i < 12; i++) await env.signIn("user:u1", wrong);
    expect((await env.signIn("user:u1", wrong)).status).toBe(401);
    expect((await env.change(goodPassword)).status).toBe(200);
  });

  it("lets the user try again once the lockout has passed", async () => {
    const env = await setupUser();
    for (let i = 0; i < 11; i++) await env.remove(wrong);
    await env.db.update(passwordThrottle).set({ lockedUntil: Date.now() - 1 });
    expect((await env.remove(goodPassword)).status).toBe(200);
  });

  it("answers 401 to anonymous requests without touching the throttle table", async () => {
    const env = await setupUser();
    const body = { newPassword: next, currentPassword: wrong };
    expect((await env.auth.api.passwordSet({ body, asResponse: true })).status).toBe(401);
    expect(
      (
        await env.auth.api.passwordRemove({
          body: { currentPassword: wrong },
          asResponse: true,
        })
      ).status,
    ).toBe(401);
    expect(await env.db.select().from(passwordThrottle)).toHaveLength(0);
  });

  it("does not count setting a first password, which has no current one to guess", async () => {
    const env = await setup();
    await env.addUser("u1", ["p1"]);
    const res = await env.auth.api.passwordSet({
      headers: await env.headersFor("u1"),
      body: { username: "alice", newPassword: goodPassword },
      asResponse: true,
    });
    expect(res.status).toBe(200);
    expect(await env.db.select().from(passwordThrottle)).toHaveLength(0);
  });
});

describe("sign-in activity", () => {
  const chrome =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0.0.0 Safari/537.36";

  it("records a successful password sign-in with the device", async () => {
    const { auth, addUser, addPassword, db } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    await auth.api.passwordSignIn({
      body: { username: "alice", password: goodPassword },
      headers: new Headers({ "user-agent": chrome }),
    });
    expect(await listSignInActivity(db, "u1")).toMatchObject([
      { method: "password", success: true, device: "Chrome on Windows" },
    ]);
  });

  it("records a wrong password against the account, and nothing for an unknown username", async () => {
    const { signIn, addUser, addPassword, db } = await setup();
    await addUser("u1");
    await addPassword("u1", "alice", goodPassword);
    await signIn("alice", "wrong password!!");
    await signIn("nobody", "wrong password!!");
    expect(await listSignInActivity(db, "u1")).toMatchObject([
      { method: "password", success: false },
    ]);
  });
});

describe("password sign-up with a setup token", () => {
  const token = "operator-setup-token";
  const body = {
    context: JSON.stringify({ name: "Sam" }),
    username: "sam",
    password: goodPassword,
  };
  const signUpWith = (env: Awaited<ReturnType<typeof setupAuth>>, provided?: string) =>
    env.auth.api.passwordSignUp({
      body: body as never,
      headers: provided ? new Headers({ "x-magpie-setup-token": provided }) : undefined,
      asResponse: true,
    });

  it("refuses the first account without the token or with a wrong one", async () => {
    const env = await setupAuth({ passwordAuth: true, setupToken: token });
    for (const provided of [undefined, "wrong-token-value"]) {
      const res = await signUpWith(env, provided);
      expect(res.status).toBe(403);
      expect((await res.json()).message).toBe("The setup token is missing or wrong.");
    }
    expect(await env.adapter.count({ model: "user" })).toBe(0);
  });

  it("creates the first account with the token and then needs only invites", async () => {
    const env = await setupAuth({ passwordAuth: true, setupToken: token });
    expect((await signUpWith(env, token)).status).toBe(200);
    expect(await env.adapter.count({ model: "user" })).toBe(1);
    const owner = (await env.adapter.findOne<{ id: string }>({ model: "user", where: [] }))!;
    const { token: invite } = await createInvite(env.adapter, owner.id);
    const res = await env.auth.api.passwordSignUp({
      body: { ...body, username: "robin", context: JSON.stringify({ name: "Robin" }) } as never,
      headers: new Headers({ "x-magpie-invite": invite }),
      asResponse: true,
    });
    expect(res.status).toBe(200);
  });

  it("is not required when no token is configured", async () => {
    const env = await setupAuth({ passwordAuth: true });
    expect((await signUpWith(env)).status).toBe(200);
  });
});
