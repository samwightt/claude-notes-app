import type { DBAdapter } from "better-auth";
import { makeSignature } from "better-auth/crypto";
import { createTestDb } from "../db/test-helpers";
import { createAuth } from "./create-auth";

export const testSecret = "test-secret-test-secret-test-secret-1234";

export async function setupAuth({
  passwordAuth = false,
  clientIpHeader,
  setupToken,
}: { passwordAuth?: boolean; clientIpHeader?: string; setupToken?: string } = {}) {
  const db = await createTestDb();
  const auth = createAuth({
    db: db as never,
    baseURL: "http://localhost",
    secret: testSecret,
    passwordAuth,
    clientIpHeader,
    setupToken,
  });
  const context = await auth.$context;
  const adapter = context.adapter as unknown as DBAdapter;

  async function addUser(id: string, passkeyIds: string[] = []) {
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

  async function addPassword(userId: string, username: string, password: string) {
    await adapter.update({
      model: "user",
      where: [{ field: "id", value: userId }],
      update: { username },
    });
    await context.internalAdapter.linkAccount({
      userId,
      providerId: "credential",
      accountId: userId,
      password: await context.password.hash(password),
    });
  }

  async function headersFor(userId: string, { ageMs = 0 }: { ageMs?: number } = {}) {
    const session = await context.internalAdapter.createSession(userId, false, {
      createdAt: new Date(Date.now() - ageMs),
    });
    const signature = await makeSignature(session.token, testSecret);
    const value = encodeURIComponent(`${session.token}.${signature}`);
    return new Headers({ cookie: `${context.authCookies.sessionToken.name}=${value}` });
  }

  const remaining = async (userId: string) =>
    (await adapter.findMany({ model: "passkey", where: [{ field: "userId", value: userId }] }))
      .length;

  return { db, auth, context, adapter, addUser, addPassword, headersFor, remaining };
}
