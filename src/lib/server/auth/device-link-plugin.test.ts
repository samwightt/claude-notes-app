import { describe, expect, it } from "vite-plus/test";
import { deviceLinkPaths } from "../../device-link-paths";
import {
  DEVICE_SESSION_TTL_MS,
  issueDeviceLink,
  listDeviceLinks,
  revokeDeviceLink,
} from "./device-links";
import { listSignInActivity } from "./sign-in-activity";
import { restrictedSessionMessage, restrictedSessionPaths } from "../authz";
import { assertFreshSession } from "./fresh-session";
import { setupAuth } from "./test-helpers";

async function setup() {
  const env = await setupAuth();
  await env.addUser("alice");
  const redeem = (token: unknown, headers: Record<string, string> = {}) =>
    env.auth.handler(
      new Request(`http://localhost/api/auth${deviceLinkPaths.redeem}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost", ...headers },
        body: JSON.stringify({ token }),
      }),
    );
  const sessions = (userId: string) =>
    env.adapter.findMany<{ expiresAt: Date }>({
      model: "session",
      where: [{ field: "userId", value: userId }],
    });
  return { ...env, redeem, sessions };
}

describe("device link sign-in", () => {
  it("signs the issuing user in with a short session and records it", async () => {
    const { db, redeem, sessions } = await setup();
    const { token } = await issueDeviceLink(db, "alice");
    const before = Date.now();
    const res = await redeem(token, { "user-agent": "Mozilla/5.0 (iPhone) Safari/604.1" });
    expect(res.status).toBe(200);
    expect(res.headers.get("set-cookie")).toContain("session_token");
    const [session] = await sessions("alice");
    const lifetime = new Date(session.expiresAt).getTime() - before;
    expect(lifetime).toBeGreaterThan(DEVICE_SESSION_TTL_MS - 60_000);
    expect(lifetime).toBeLessThanOrEqual(DEVICE_SESSION_TTL_MS + 1000);
    expect(await listSignInActivity(db, "alice")).toMatchObject([
      { method: "link", success: true },
    ]);
  });

  it("keeps the short expiry when the session is used", async () => {
    const { db, auth, redeem, sessions } = await setup();
    const { token } = await issueDeviceLink(db, "alice");
    const res = await redeem(token);
    const cookie = res.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const [before] = await sessions("alice");
    const current = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(current?.user.id).toBe("alice");
    const [after] = await sessions("alice");
    expect(new Date(after.expiresAt).getTime()).toBe(new Date(before.expiresAt).getTime());
  });

  it("works once", async () => {
    const { db, redeem, sessions } = await setup();
    const { token } = await issueDeviceLink(db, "alice");
    expect((await redeem(token)).status).toBe(200);
    const again = await redeem(token);
    expect(again.status).toBe(401);
    expect(again.headers.get("set-cookie")).toBeNull();
    expect(await sessions("alice")).toHaveLength(1);
  });

  it("gives the same generic error for unknown, malformed, revoked and missing tokens", async () => {
    const { db, redeem, sessions, adapter } = await setup();
    const revoked = await issueDeviceLink(db, "alice");
    await revokeDeviceLink(db, "alice", revoked.id);
    const results = await Promise.all(
      ["x".repeat(43), "short", revoked.token, undefined, 42].map(async (token) => {
        const res = await redeem(token);
        return [res.status, ((await res.json()) as { message: string }).message];
      }),
    );
    expect(new Set(results.map((r) => JSON.stringify(r)))).toEqual(
      new Set([JSON.stringify([401, "This link is invalid or has expired."])]),
    );
    expect(await sessions("alice")).toHaveLength(0);
    expect(await adapter.count({ model: "user" })).toBe(1);
  });

  it("never creates an account", async () => {
    const { redeem, adapter } = await setup();
    await redeem("y".repeat(43));
    expect(await adapter.count({ model: "user" })).toBe(1);
  });

  it("blocks the eleventh attempt in a minute from one address", async () => {
    const { redeem } = await setup();
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      statuses.push((await redeem("z".repeat(43), { "x-forwarded-for": "203.0.113.5" })).status);
    }
    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses[10]).toBe(429);
    expect((await redeem("z".repeat(43), { "x-forwarded-for": "203.0.113.6" })).status).toBe(401);
  });

  describe("restricted link session", () => {
    async function linkCookie(env: Awaited<ReturnType<typeof setup>>) {
      const { token } = await issueDeviceLink(env.db, "alice");
      const res = await env.redeem(token);
      return res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
    }

    const post = (
      env: Awaited<ReturnType<typeof setup>>,
      path: string,
      cookie: string,
      body: unknown = {},
    ) =>
      env.auth.handler(
        new Request(`http://localhost/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost", cookie },
          body: JSON.stringify(body),
        }),
      );

    it("marks the session and is fresh enough to add a passkey", async () => {
      const env = await setup();
      const cookie = await linkCookie(env);
      const session = await env.auth.api.getSession({ headers: new Headers({ cookie }) });
      expect(session).not.toBeNull();
      const current = session!.session as { viaDeviceLink?: boolean; createdAt: Date };
      expect(current.viaDeviceLink).toBe(true);
      expect(() => assertFreshSession(current)).not.toThrow();
    });

    it.each(restrictedSessionPaths)("blocks %s", async (path) => {
      const env = await setup();
      const cookie = await linkCookie(env);
      const res = await post(env, path, cookie, { id: "x", token: "x" });
      expect(res.status).toBe(403);
      expect(((await res.json()) as { message: string }).message).toBe(restrictedSessionMessage);
    });

    it("leaves ordinary sessions alone", async () => {
      const env = await setup();
      const headers = await env.headersFor("alice");
      const res = await post(env, "/revoke-other-sessions", headers.get("cookie")!);
      expect(res.status).toBe(200);
    });

    it("does not block starting a passkey registration", async () => {
      const env = await setup();
      const cookie = await linkCookie(env);
      const res = await env.auth.handler(
        new Request("http://localhost/api/auth/passkey/generate-register-options?name=Phone", {
          headers: { cookie },
        }),
      );
      expect(res.status).toBe(200);
    });

    it("keeps ordinary sessions unmarked", async () => {
      const env = await setup();
      const headers = await env.headersFor("alice");
      const session = await env.auth.api.getSession({ headers });
      expect(session).not.toBeNull();
      expect((session!.session as { viaDeviceLink?: boolean }).viaDeviceLink).toBe(false);
    });
  });

  describe("pending links when access is cut off", () => {
    const post = (
      env: Awaited<ReturnType<typeof setup>>,
      path: string,
      cookie: string,
      body: unknown = {},
    ) =>
      env.auth.handler(
        new Request(`http://localhost/api/auth${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost", cookie },
          body: JSON.stringify(body),
        }),
      );

    it.each(["/revoke-sessions", "/revoke-other-sessions"])(
      "revokes unused links on %s",
      async (path) => {
        const env = await setup();
        await env.addUser("bob");
        await issueDeviceLink(env.db, "alice");
        await issueDeviceLink(env.db, "bob");
        const headers = await env.headersFor("alice");
        expect((await post(env, path, headers.get("cookie")!)).status).toBe(200);
        expect(await listDeviceLinks(env.db, "alice")).toEqual([]);
        expect(await listDeviceLinks(env.db, "bob")).toHaveLength(1);
      },
    );

    it("revokes unused links when a passkey is deleted, but not when the deletion is refused", async () => {
      const env = await setup();
      await env.addUser("carol", ["p1", "p2"]);
      await issueDeviceLink(env.db, "carol");
      const cookie = (await env.headersFor("carol")).get("cookie")!;
      const refused = await post(env, "/passkey/delete-passkey", cookie, { id: "nope" });
      expect(refused.status).toBeGreaterThanOrEqual(400);
      expect(await listDeviceLinks(env.db, "carol")).toHaveLength(1);
      const ok = await post(env, "/passkey/delete-passkey", cookie, { id: "p1" });
      expect(ok.status).toBe(200);
      expect(await listDeviceLinks(env.db, "carol")).toEqual([]);
    });

    it("leaves links alone for requests that are not signed in", async () => {
      const env = await setup();
      await issueDeviceLink(env.db, "alice");
      expect((await post(env, "/revoke-sessions", "")).status).toBe(401);
      expect(await listDeviceLinks(env.db, "alice")).toHaveLength(1);
    });

    it("does not touch links when the session is a one-time link session", async () => {
      const env = await setup();
      const { token } = await issueDeviceLink(env.db, "alice");
      const res = await env.redeem(token);
      const cookie = res.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .join("; ");
      await issueDeviceLink(env.db, "alice");
      expect((await post(env, "/revoke-sessions", cookie)).status).toBe(403);
      expect(await listDeviceLinks(env.db, "alice")).toHaveLength(1);
    });
  });
});
