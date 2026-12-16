import { describe, expect, it } from "vite-plus/test";
import { createTestDb } from "./db/test-helpers";
import {
  authz,
  canSignUp,
  gate,
  isPublicPath,
  requireFreshSession,
  requireFullSession,
  requireUser,
  restrictedSessionPaths,
  type Resource,
} from "./authz";

const db = await createTestDb();

const resources: Resource[] = [
  { type: "item", userId: "alice" },
  { type: "tag", userId: "alice" },
  { type: "link", userId: "alice" },
  { type: "invite", userId: "alice" },
];

describe("authz resource rules", () => {
  for (const rule of ["canView", "canEdit", "canDelete"] as const) {
    describe(`${rule}`, () => {
      for (const resource of resources) {
        it(`allows the owner of a ${resource.type}`, async () => {
          const policy = authz(db);
          expect(await policy[rule]({ id: "alice" }, resource)).toBe(true);
        });
        it(`denies another user on a ${resource.type}`, async () => {
          const policy = authz(db);
          expect(await policy[rule]({ id: "bob" }, resource)).toBe(false);
        });
        it(`denies an unauthenticated viewer on a ${resource.type}`, async () => {
          const policy = authz(db);
          expect(await policy[rule](null, resource)).toBe(false);
          expect(await policy[rule](undefined, resource)).toBe(false);
        });
      }
    });
  }
});

describe("authz account rules", () => {
  it("opens signup only for the first user or with a usable invite", () => {
    expect(canSignUp({ usersExist: false, hasUsableInvite: false })).toBe(true);
    expect(canSignUp({ usersExist: true, hasUsableInvite: true })).toBe(true);
    expect(canSignUp({ usersExist: true, hasUsableInvite: false })).toBe(false);
  });

  it("only exposes the sign-in and auth paths without a session", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/setup")).toBe(true);
    expect(isPublicPath("/api/auth/passkey")).toBe(true);
    expect(isPublicPath("/login/")).toBe(true);
    expect(isPublicPath("/manifest.webmanifest")).toBe(true);
    expect(isPublicPath("/icons/apple-touch-icon.png")).toBe(true);
    expect(gate(null, "/manifest.webmanifest")).toBe("allow");
    expect(isPublicPath("/iconsx")).toBe(false);
    expect(isPublicPath("/device-link/abc")).toBe(true);
    expect(isPublicPath("/add-device")).toBe(false);
    expect(gate(null, "/add-device")).toBe("login");
    expect(gate(null, "/device-link/abc")).toBe("allow");
    expect(isPublicPath("/")).toBe(false);
    expect(isPublicPath("/api/upload")).toBe(false);
    expect(isPublicPath("/items/x/original")).toBe(false);
  });

  it.each(["/loginfoo", "/login-x", "/setup-anything", "/setupx/y", "/api/authfoo", "/api/auth-x"])(
    "does not treat %s as public",
    (path) => {
      expect(isPublicPath(path)).toBe(false);
      expect(gate(null, path)).not.toBe("allow");
    },
  );

  it("gates signed-out requests: 401 for the API, login for pages, open for public paths", () => {
    expect(gate(null, "/api/upload")).toBe("unauthorized");
    expect(gate(null, "/items/x/original")).toBe("login");
    expect(gate(null, "/login")).toBe("allow");
    expect(gate({ id: "alice" }, "/api/upload")).toBe("allow");
  });

  it("requireUser passes on the message", () => {
    expect(() => requireUser(null, "Sign in to upload.")).toThrowError(
      expect.objectContaining({
        status: 401,
        body: expect.objectContaining({ message: "Sign in to upload." }),
      }),
    );
  });

  it("requireUser returns the user or throws 401", () => {
    expect(requireUser({ id: "alice" })).toEqual({ id: "alice" });
    expect(() => requireUser(null)).toThrowError(expect.objectContaining({ status: 401 }));
  });
});

describe("requireFreshSession", () => {
  const now = Date.parse("2026-03-01T12:00:00Z");

  it("allows a session created within the last ten minutes", () => {
    expect(() => requireFreshSession(new Date(now - 60_000), now)).not.toThrow();
  });

  it("denies an older session", () => {
    expect(() => requireFreshSession(new Date(now - 11 * 60_000), now)).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });

  it("denies a request with no session", () => {
    expect(() => requireFreshSession(null, now)).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => requireFreshSession(undefined, now)).toThrow(
      expect.objectContaining({ status: 403 }),
    );
  });
});

describe("requireFullSession", () => {
  it("allows ordinary sessions", () => {
    expect(() => requireFullSession(false)).not.toThrow();
    expect(() => requireFullSession(undefined)).not.toThrow();
  });

  it("denies a session created from a one-time link", () => {
    expect(() => requireFullSession(true)).toThrow(expect.objectContaining({ status: 403 }));
  });

  it("restricts every endpoint that could keep or widen access, but not adding a passkey", () => {
    expect(restrictedSessionPaths).toEqual(
      expect.arrayContaining([
        "/passkey/delete-passkey",
        "/revoke-other-sessions",
        "/magpie/password/set",
      ]),
    );
    expect(restrictedSessionPaths).not.toContain("/passkey/verify-registration");
    expect(restrictedSessionPaths).not.toContain("/passkey/generate-register-options");
  });
});
