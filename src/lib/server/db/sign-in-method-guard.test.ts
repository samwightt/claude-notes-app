import { afterAll, beforeAll, describe, expect, it } from "vite-plus/test";
import { and, eq } from "drizzle-orm";
import { account, passkey, user } from "./auth-schema";
import { realPostgresAvailable, startRealPostgres } from "./real-postgres";
import { createTestDb, createTestUser } from "./test-helpers";

type Db = Awaited<ReturnType<typeof createTestDb>>;

const passkeyRow = (userId: string, id: string) => ({
  id,
  userId,
  publicKey: "key",
  credentialID: `cred-${id}`,
  counter: 0,
  deviceType: "multiDevice",
  backedUp: true,
});

const passwordRow = (userId: string, password: string | null = "hash") => ({
  id: `acct-${userId}`,
  userId,
  accountId: userId,
  providerId: "credential",
  password,
});

const rejection = (promise: PromiseLike<unknown>) =>
  promise.then(
    () => null,
    (error: { cause?: { code?: string; message?: string } }) => error.cause ?? error,
  );

const lastMethodError = {
  code: "MG001",
  message: "cannot remove the last sign-in method",
};

async function addUser(db: Db, id: string, passkeys: string[], password = false) {
  await createTestUser(db, id);
  for (const key of passkeys) await db.insert(passkey).values(passkeyRow(id, key));
  if (password) await db.insert(account).values(passwordRow(id));
}

describe("last sign-in method guard in the database", () => {
  it("refuses to delete the only passkey", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1"]);
    expect(await rejection(db.delete(passkey).where(eq(passkey.id, "p1")))).toMatchObject(
      lastMethodError,
    );
    expect(await db.select().from(passkey)).toHaveLength(1);
  });

  it("allows deleting one of several passkeys but not the last", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1", "p2"]);
    await db.delete(passkey).where(eq(passkey.id, "p1"));
    expect(await rejection(db.delete(passkey).where(eq(passkey.id, "p2")))).toMatchObject(
      lastMethodError,
    );
  });

  it("allows deleting the only passkey while a password remains", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1"], true);
    await db.delete(passkey).where(eq(passkey.id, "p1"));
    expect(await db.select().from(passkey)).toHaveLength(0);
  });

  it("does not count an empty credential row as a password", async () => {
    const db = await createTestDb();
    await createTestUser(db, "u1");
    await db.insert(passkey).values(passkeyRow("u1", "p1"));
    await db.insert(account).values(passwordRow("u1", null));
    expect(await rejection(db.delete(passkey).where(eq(passkey.id, "p1")))).toMatchObject(
      lastMethodError,
    );
  });

  it("refuses to delete the password of a user without passkeys", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", [], true);
    expect(await rejection(db.delete(account).where(eq(account.userId, "u1")))).toMatchObject(
      lastMethodError,
    );
  });

  it("allows deleting the password while a passkey remains", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1"], true);
    await db.delete(account).where(eq(account.userId, "u1"));
    expect(await db.select().from(account)).toHaveLength(0);
  });

  it("does not guard other providers' accounts", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", []);
    await db
      .insert(account)
      .values({ id: "g", userId: "u1", accountId: "g", providerId: "github" });
    await db.delete(account).where(and(eq(account.userId, "u1"), eq(account.providerId, "github")));
    expect(await db.select().from(account)).toHaveLength(0);
  });

  it("does not look at other users' methods", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1"]);
    await addUser(db, "u2", ["p2"]);
    expect(await rejection(db.delete(passkey).where(eq(passkey.id, "p1")))).toMatchObject(
      lastMethodError,
    );
    expect(await db.select().from(passkey)).toHaveLength(2);
  });

  it("still lets a whole user be deleted", async () => {
    const db = await createTestDb();
    await addUser(db, "u1", ["p1", "p2"], true);
    await addUser(db, "u2", ["p3"]);
    await db.delete(user).where(eq(user.id, "u1"));
    expect(await db.select().from(passkey)).toHaveLength(1);
    expect(await db.select().from(account)).toHaveLength(0);
  });
});

describe.skipIf(!realPostgresAvailable && !process.env.CI)(
  "concurrent removals on a real Postgres",
  () => {
    let server: Awaited<ReturnType<typeof startRealPostgres>>;

    beforeAll(async () => {
      server = await startRealPostgres();
    }, 60_000);

    afterAll(async () => {
      await server?.stop();
    }, 30_000);

    async function settle(statements: PromiseLike<unknown>[]) {
      const results = await Promise.allSettled(statements);
      return {
        ok: results.filter((r) => r.status === "fulfilled").length,
        refused: results.filter((r) => r.status === "rejected").length,
      };
    }

    async function seed(id: string, passkeys: string[], password = false) {
      await server.db.insert(user).values({ id, name: id, email: `${id}@example.com` });
      for (const key of passkeys) await server.db.insert(passkey).values(passkeyRow(id, key));
      if (password) await server.db.insert(account).values(passwordRow(id));
    }

    const remaining = async (id: string) =>
      (await server.db.select().from(passkey).where(eq(passkey.userId, id))).length;

    async function overlap(first: string, second: string) {
      const a = await server.pool.connect();
      const b = await server.pool.connect();
      try {
        await a.query("begin");
        await b.query("begin");
        await a.query(first);
        const pending = b.query(second).then(
          () => "ok",
          (error: { code?: string }) =>
            error.code === "MG001" ? "refused" : `error ${error.code}`,
        );
        await new Promise((resolve) => setTimeout(resolve, 200));
        await a.query("commit");
        const outcome = await pending;
        await b.query(outcome === "ok" ? "commit" : "rollback");
        return outcome;
      } finally {
        a.release();
        b.release();
      }
    }

    it("refuses the second of two overlapping deletes of the last two passkeys", async () => {
      await seed("race-1", ["race-1-a", "race-1-b"]);
      const outcome = await overlap(
        `delete from passkey where id = 'race-1-a'`,
        `delete from passkey where id = 'race-1-b'`,
      );
      expect(outcome).toBe("refused");
      expect(await remaining("race-1")).toBe(1);
    });

    it("refuses removing the password while the last passkey is being deleted", async () => {
      await seed("race-2", ["race-2-a"], true);
      const outcome = await overlap(
        `delete from passkey where id = 'race-2-a'`,
        `delete from account where user_id = 'race-2'`,
      );
      expect(outcome).toBe("refused");
      expect(await remaining("race-2")).toBe(0);
      expect(
        await server.db.select().from(account).where(eq(account.userId, "race-2")),
      ).toHaveLength(1);
    });

    it("lets exactly one of two simultaneous deletes succeed", async () => {
      for (let round = 0; round < 10; round++) {
        const id = `burst-${round}`;
        await seed(id, [`${id}-a`, `${id}-b`]);
        const outcome = await settle([
          server.db.delete(passkey).where(eq(passkey.id, `${id}-a`)),
          server.db.delete(passkey).where(eq(passkey.id, `${id}-b`)),
        ]);
        expect(outcome).toEqual({ ok: 1, refused: 1 });
        expect(await remaining(id)).toBe(1);
      }
    });

    it("does not block deletes for different users", async () => {
      await seed("solo-1", ["s1a", "s1b"]);
      await seed("solo-2", ["s2a", "s2b"]);
      const outcome = await settle([
        server.db.delete(passkey).where(eq(passkey.id, "s1a")),
        server.db.delete(passkey).where(eq(passkey.id, "s2a")),
      ]);
      expect(outcome).toEqual({ ok: 2, refused: 0 });
    });
  },
);
