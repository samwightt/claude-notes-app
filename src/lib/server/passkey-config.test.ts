import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { passkey } from "@better-auth/passkey";
import { describe, expect, it } from "vite-plus/test";
import { createTestDb } from "./db/test-helpers";
import * as schema from "./db/schema";
import { passkeyOptions } from "./passkey-config";

async function makeAuth(rpID = "magpie.tail1234.ts.net") {
  const db = await createTestDb();
  return betterAuth({
    baseURL: `https://${rpID}`,
    secret: "test-secret-test-secret-test-secret-1234",
    database: drizzleAdapter(db, { provider: "pg", schema }),
    plugins: [
      passkey({
        ...passkeyOptions(rpID),
        registration: { requireSession: false, resolveUser: () => ({ id: "u1", name: "Alice" }) },
      }),
    ],
  });
}

describe("passkeyOptions", () => {
  it("never restricts authenticatorAttachment", () => {
    expect(passkeyOptions("x").authenticatorSelection).not.toHaveProperty(
      "authenticatorAttachment",
    );
  });

  it("requires user verification, so presence alone cannot sign in", () => {
    expect(passkeyOptions("x").authenticatorSelection.userVerification).toBe("required");
  });

  it("requires discoverable credentials, since sign-in has no username", () => {
    expect(passkeyOptions("x").authenticatorSelection.residentKey).toBe("required");
  });
});

describe("generated WebAuthn options", () => {
  it("sign-in options use the configured RP ID with no allowCredentials, so hybrid is offered", async () => {
    const auth = await makeAuth();
    const options = await auth.api.generatePasskeyAuthenticationOptions({ headers: new Headers() });
    expect(options.rpId).toBe("magpie.tail1234.ts.net");
    expect(options.allowCredentials ?? []).toEqual([]);
    expect(options.userVerification).toBe("required");
  });

  it("registration options allow any authenticator attachment and require resident keys", async () => {
    const auth = await makeAuth();
    const options = await auth.api.generatePasskeyRegistrationOptions({
      headers: new Headers(),
      query: { context: "u1:Alice" },
    });
    expect(options.rp).toEqual({ name: "Magpie", id: "magpie.tail1234.ts.net" });
    expect(options.authenticatorSelection).toMatchObject({
      residentKey: "required",
      userVerification: "required",
    });
    expect(options.authenticatorSelection).not.toHaveProperty("authenticatorAttachment");
    expect(options.excludeCredentials ?? []).toEqual([]);
  });
});
