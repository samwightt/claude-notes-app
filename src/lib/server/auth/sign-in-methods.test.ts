import type { DBAdapter } from "better-auth";
import { describe, expect, it } from "vite-plus/test";
import {
  asLastMethodError,
  assertCanRemovePassword,
  assertCanRemovePasskey,
  hasPassword,
  lastMethodMessage,
  mapLastMethodErrors,
  signInMethodGuard,
} from "./sign-in-methods";
import { FRESH_SESSION_MS, staleSessionMessage } from "./fresh-session";
import { setupAuth as setup } from "./test-helpers";

describe("assertCanRemovePasskey", () => {
  it("rejects removing the only passkey", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1"]);
    await expect(assertCanRemovePasskey(adapter, "u1", "p1", false)).rejects.toMatchObject({
      statusCode: 400,
      body: { message: lastMethodMessage },
    });
  });

  it("allows removing one of several passkeys", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1", "p2"]);
    await expect(assertCanRemovePasskey(adapter, "u1", "p1", false)).resolves.toBeUndefined();
  });

  it("leaves ids that are not the caller's to the ownership check", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    await expect(assertCanRemovePasskey(adapter, "u1", "p2", false)).resolves.toBeUndefined();
  });
});

describe("password as a sign-in method", () => {
  it("lets the only passkey go when a password remains and password sign-in is on", async () => {
    const { adapter, addUser, addPassword } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    expect(await hasPassword(adapter, "u1")).toBe(true);
    await expect(assertCanRemovePasskey(adapter, "u1", "p1", true)).resolves.toBeUndefined();
  });

  it("does not count a password when password sign-in is off", async () => {
    const { adapter, addUser, addPassword } = await setup();
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    await expect(assertCanRemovePasskey(adapter, "u1", "p1", false)).rejects.toMatchObject({
      body: { message: lastMethodMessage },
    });
  });

  it("refuses to remove the password of a user without passkeys", async () => {
    const { adapter, addUser, addPassword } = await setup({ passwordAuth: true });
    await addUser("u1");
    await addPassword("u1", "alice", "correct horse battery");
    await expect(assertCanRemovePassword(adapter, "u1")).rejects.toMatchObject({
      statusCode: 400,
      body: { message: lastMethodMessage },
    });
  });

  it("allows removing the password while a passkey remains", async () => {
    const { adapter, addUser, addPassword } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    await expect(assertCanRemovePassword(adapter, "u1")).resolves.toBeUndefined();
  });

  it("reports no password for users who never set one", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1"]);
    expect(await hasPassword(adapter, "u1")).toBe(false);
  });
});

describe("sign-in method guard hook", () => {
  it("matches the passkey delete and account unlink endpoints only", () => {
    const [passkey, registration, unlink] = signInMethodGuard({ passwordEnabled: true }).hooks
      .before;
    expect(passkey.matcher({ path: "/passkey/delete-passkey" } as never)).toBe(true);
    expect(passkey.matcher({ path: "/passkey/update-passkey" } as never)).toBe(false);
    for (const path of [
      "/passkey/generate-register-options",
      "/passkey/verify-registration",
      "/passkey/delete-passkey",
    ]) {
      expect(registration.matcher({ path } as never)).toBe(true);
    }
    expect(registration.matcher({ path: "/passkey/verify-authentication" } as never)).toBe(false);
    for (const path of ["/unlink-account", "/change-password", "/set-password", "/sign-in/email"]) {
      expect(unlink.matcher({ path } as never)).toBe(true);
    }
    expect(unlink.matcher({ path: "/get-session" } as never)).toBe(false);
  });
});

describe("passkey management endpoints", () => {
  it("deletes the last passkey when a password remains", async () => {
    const { auth, addUser, addPassword, headersFor, remaining } = await setup({
      passwordAuth: true,
    });
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    await auth.api.deletePasskey({ headers: await headersFor("u1"), body: { id: "p1" } });
    expect(await remaining("u1")).toBe(0);
  });

  it("blocks Better Auth's own password endpoints, which skip the policy", async () => {
    const { auth, addUser, addPassword, headersFor } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    const headers = await headersFor("u1");
    await expect(
      auth.api.changePassword({
        headers,
        body: { currentPassword: "correct horse battery", newPassword: "short123" },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("does not let update-user write a username", async () => {
    const { auth, adapter, addUser, headersFor } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await auth.api
      .updateUser({ headers: await headersFor("u1"), body: { username: "Admin" } as never })
      .catch(() => undefined);
    const row = await adapter.findOne<{ username: string | null }>({
      model: "user",
      where: [{ field: "id", value: "u1" }],
    });
    expect(row?.username).toBeNull();
  });

  it("blocks unlinking accounts over HTTP", async () => {
    const { auth, addUser, headersFor } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await expect(
      auth.api.unlinkAccount({
        headers: await headersFor("u1"),
        body: { providerId: "credential" } as never,
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });

  it("refuses to delete the last passkey and keeps it", async () => {
    const { auth, addUser, headersFor, remaining } = await setup();
    await addUser("u1", ["p1"]);
    const headers = await headersFor("u1");
    await expect(auth.api.deletePasskey({ headers, body: { id: "p1" } })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(await remaining("u1")).toBe(1);
  });

  it("deletes a passkey when another remains", async () => {
    const { auth, addUser, headersFor, remaining } = await setup();
    await addUser("u1", ["p1", "p2"]);
    const headers = await headersFor("u1");
    await auth.api.deletePasskey({ headers, body: { id: "p1" } });
    expect(await remaining("u1")).toBe(1);
  });

  it("does not let a user delete or rename another user's passkey", async () => {
    const { auth, addUser, headersFor, remaining } = await setup();
    await addUser("u1", ["p1", "p1b"]);
    await addUser("u2", ["p2", "p2b"]);
    const headers = await headersFor("u1");
    await expect(auth.api.deletePasskey({ headers, body: { id: "p2" } })).rejects.toBeInstanceOf(
      Error,
    );
    await expect(
      auth.api.updatePasskey({ headers, body: { id: "p2", name: "mine now" } }),
    ).rejects.toBeInstanceOf(Error);
    expect(await remaining("u2")).toBe(2);
  });

  it("rejects an unauthenticated passkey delete", async () => {
    const { auth, addUser, remaining } = await setup();
    await addUser("u1", ["p1", "p2"]);
    await expect(
      auth.api.deletePasskey({ headers: new Headers(), body: { id: "p1" } }),
    ).rejects.toMatchObject({ statusCode: 401 });
    expect(await remaining("u1")).toBe(2);
  });

  it("answers the friendly error when two deletes race for the last two passkeys", async () => {
    const { auth, addUser, headersFor, remaining } = await setup();
    await addUser("u1", ["p1", "p2"]);
    const headers = await headersFor("u1");
    const results = await Promise.allSettled([
      auth.api.deletePasskey({ headers, body: { id: "p1" } }),
      auth.api.deletePasskey({ headers, body: { id: "p2" } }),
    ]);
    const rejected = results.filter((r) => r.status === "rejected");
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(rejected).toHaveLength(1);
    expect(rejected[0]).toMatchObject({
      reason: { statusCode: 400, body: { message: lastMethodMessage } },
    });
    expect(await remaining("u1")).toBe(1);
  });

  it("answers the friendly error when the password disappears before the delete lands", async () => {
    const { adapter, addUser, addPassword } = await setup({ passwordAuth: true });
    await addUser("u1", ["p1"]);
    await addPassword("u1", "alice", "correct horse battery");
    await adapter.deleteMany({
      model: "account",
      where: [{ field: "userId", value: "u1" }],
    });
    await expect(
      adapter.delete({ model: "passkey", where: [{ field: "id", value: "p1" }] }),
    ).rejects.toMatchObject({ statusCode: 400, body: { message: lastMethodMessage } });
  });

  it("signs out other sessions, but not this one, when a passkey is deleted", async () => {
    const { auth, context, addUser, headersFor } = await setup();
    await addUser("u1", ["p1", "p2"]);
    const current = await headersFor("u1");
    const other = await headersFor("u1");
    await auth.api.deletePasskey({ headers: current, body: { id: "p1" } });
    expect(await auth.api.getSession({ headers: current })).not.toBeNull();
    expect(await auth.api.getSession({ headers: other })).toBeNull();
    expect(await context.internalAdapter.listSessions("u1")).toHaveLength(1);
  });

  it("asks for a fresh sign-in before deleting a passkey and keeps it", async () => {
    const { auth, addUser, headersFor, remaining } = await setup();
    await addUser("u1", ["p1", "p2"]);
    const stale = await headersFor("u1", { ageMs: FRESH_SESSION_MS + 60_000 });
    await expect(
      auth.api.deletePasskey({ headers: stale, body: { id: "p1" } }),
    ).rejects.toMatchObject({ statusCode: 403, body: { message: staleSessionMessage } });
    expect(await remaining("u1")).toBe(2);
    await auth.api.deletePasskey({ headers: await headersFor("u1"), body: { id: "p1" } });
    expect(await remaining("u1")).toBe(1);
  });

  it("keeps other sessions when a passkey delete is refused", async () => {
    const { auth, addUser, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    const current = await headersFor("u1");
    const other = await headersFor("u1");
    await expect(
      auth.api.deletePasskey({ headers: current, body: { id: "p1" } }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(await auth.api.getSession({ headers: other })).not.toBeNull();
  });

  it("asks for a fresh sign-in before adding a passkey to a signed-in account", async () => {
    const { auth, addUser, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    const stale = await headersFor("u1", { ageMs: FRESH_SESSION_MS + 60_000 });
    await expect(
      auth.api.generatePasskeyRegistrationOptions({ headers: stale }),
    ).rejects.toMatchObject({
      statusCode: 403,
      body: { message: staleSessionMessage },
    });
    await expect(
      auth.api.generatePasskeyRegistrationOptions({ headers: await headersFor("u1") }),
    ).resolves.toMatchObject({ challenge: expect.any(String) });
  });

  it("lists only the signed-in user's passkeys", async () => {
    const { auth, addUser, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    const list = await auth.api.listPasskeys({ headers: await headersFor("u1") });
    expect(list.map((p) => p.id)).toEqual(["p1"]);
  });
});

describe("asLastMethodError", () => {
  it("turns the database refusal into the friendly error", () => {
    const error = asLastMethodError({ cause: { code: "MG001" } });
    expect(error).toMatchObject({ statusCode: 400, body: { message: lastMethodMessage } });
  });

  it("also recognises a bare driver error", () => {
    expect(asLastMethodError({ code: "MG001" })).toMatchObject({ statusCode: 400 });
  });

  it("passes other errors through unchanged", () => {
    const other = new Error("boom");
    expect(asLastMethodError(other)).toBe(other);
  });

  it("leaves other check violations alone, such as the group guards", () => {
    const check = { cause: { code: "23514" } };
    expect(asLastMethodError(check)).toBe(check);
    const bare = { code: "23514" };
    expect(asLastMethodError(bare)).toBe(bare);
  });
});

describe("mapLastMethodErrors", () => {
  const boom = new Error("boom");
  const fake = () =>
    ({
      id: "fake",
      delete: async () => {
        throw boom;
      },
      deleteMany: async () => {
        throw { cause: { code: "MG001" } };
      },
      transaction: async (cb: () => Promise<unknown>) => cb(),
    }) as unknown as DBAdapter;

  it("keeps the same adapter instance and passes other errors through", async () => {
    const instance = fake();
    const adapter = mapLastMethodErrors((() => instance) as (options: never) => DBAdapter)(
      undefined as never,
    );
    expect(adapter).toBe(instance);
    await expect(adapter.delete({} as never)).rejects.toBe(boom);
  });

  it("rethrows a group-guard check violation from a transaction unmapped", async () => {
    const adapter = mapLastMethodErrors((() => fake()) as (options: never) => DBAdapter)(
      undefined as never,
    );
    const violation = {
      cause: { code: "23514", message: "an item with members must stay of kind set" },
    };
    await expect(
      adapter.transaction(async () => {
        throw violation;
      }),
    ).rejects.toBe(violation);
  });

  it("maps the trigger error from deleteMany and transactions", async () => {
    const adapter = mapLastMethodErrors((() => fake()) as (options: never) => DBAdapter)(
      undefined as never,
    );
    await expect(adapter.deleteMany({} as never)).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      adapter.transaction(async () => {
        throw { code: "MG001" };
      }),
    ).rejects.toMatchObject({ statusCode: 400, body: { message: lastMethodMessage } });
  });
});
