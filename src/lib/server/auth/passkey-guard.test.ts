import type { DBAdapter } from "better-auth";
import { makeSignature } from "better-auth/crypto";
import { describe, expect, it } from "vite-plus/test";
import { createTestDb } from "../db/test-helpers";
import { createAuth } from "./create-auth";
import { assertNotLastPasskey, lastPasskeyGuard, lastPasskeyMessage } from "./passkey-guard";

const secret = "test-secret-test-secret-test-secret-1234";

async function setup() {
  const db = await createTestDb();
  const auth = createAuth({ db: db as never, baseURL: "http://localhost", secret });
  const context = await auth.$context;
  const adapter = context.adapter as unknown as DBAdapter;

  async function addUser(id: string, passkeyIds: string[]) {
    await adapter.create({
      model: "user",
      data: {
        id,
        name: id,
        email: `${id}@magpie.invalid`,
        emailVerified: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      forceAllowId: true,
    });
    for (const passkeyId of passkeyIds) {
      await adapter.create({
        model: "passkey",
        data: {
          id: passkeyId,
          name: passkeyId,
          publicKey: "key",
          userId: id,
          credentialID: `cred-${passkeyId}`,
          counter: 0,
          deviceType: "multiDevice",
          backedUp: true,
          createdAt: new Date(),
        },
        forceAllowId: true,
      });
    }
  }

  async function headersFor(userId: string) {
    const session = await context.internalAdapter.createSession(userId);
    const signature = await makeSignature(session.token, secret);
    const value = encodeURIComponent(`${session.token}.${signature}`);
    return new Headers({ cookie: `${context.authCookies.sessionToken.name}=${value}` });
  }

  const remaining = async (userId: string) =>
    (await adapter.findMany({ model: "passkey", where: [{ field: "userId", value: userId }] }))
      .length;

  return { auth, adapter, addUser, headersFor, remaining };
}

describe("assertNotLastPasskey", () => {
  it("rejects removing the only passkey", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1"]);
    await expect(assertNotLastPasskey(adapter, "u1", "p1")).rejects.toMatchObject({
      statusCode: 400,
      body: { message: lastPasskeyMessage },
    });
  });

  it("allows removing one of several passkeys", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1", "p2"]);
    await expect(assertNotLastPasskey(adapter, "u1", "p1")).resolves.toBeUndefined();
  });

  it("leaves ids that are not the caller's to the ownership check", async () => {
    const { adapter, addUser } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    await expect(assertNotLastPasskey(adapter, "u1", "p2")).resolves.toBeUndefined();
  });
});

describe("last passkey guard hook", () => {
  it("only matches the delete endpoint", () => {
    const [hook] = lastPasskeyGuard.hooks.before;
    expect(hook.matcher({ path: "/passkey/delete-passkey" } as never)).toBe(true);
    expect(hook.matcher({ path: "/passkey/update-passkey" } as never)).toBe(false);
  });
});

describe("passkey management endpoints", () => {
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

  it("lists only the signed-in user's passkeys", async () => {
    const { auth, addUser, headersFor } = await setup();
    await addUser("u1", ["p1"]);
    await addUser("u2", ["p2"]);
    const list = await auth.api.listPasskeys({ headers: await headersFor("u1") });
    expect(list.map((p) => p.id)).toEqual(["p1"]);
  });
});
