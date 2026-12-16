import { APIError, type BetterAuthPlugin, type DBAdapter } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { assertFreshSession, revokeOtherSessions } from "./fresh-session";

export const lastMethodMessage = "You can't remove your last sign-in method.";

export async function listPasskeyIds(adapter: DBAdapter, userId: string) {
  const rows = await adapter.findMany<{ id: string }>({
    model: "passkey",
    where: [{ field: "userId", value: userId }],
  });
  return rows.map((row) => row.id);
}

export async function hasPassword(adapter: DBAdapter, userId: string) {
  const rows = await adapter.findMany<{ password: string | null }>({
    model: "account",
    where: [
      { field: "userId", value: userId },
      { field: "providerId", value: "credential" },
    ],
  });
  return rows.some((row) => Boolean(row.password));
}

export async function assertCanRemovePasskey(
  adapter: DBAdapter,
  userId: string,
  passkeyId: string,
  passwordEnabled: boolean,
) {
  const own = await listPasskeyIds(adapter, userId);
  if (own.length > 1 || !own.includes(passkeyId)) return;
  if (passwordEnabled && (await hasPassword(adapter, userId))) return;
  throw new APIError("BAD_REQUEST", { message: lastMethodMessage });
}

export const LAST_METHOD_SQLSTATE = "MG001";

export function asLastMethodError(error: unknown) {
  const code = (error as { cause?: { code?: string }; code?: string } | null) ?? {};
  if (code.cause?.code === LAST_METHOD_SQLSTATE || code.code === LAST_METHOD_SQLSTATE) {
    return new APIError("BAD_REQUEST", { message: lastMethodMessage });
  }
  return error;
}

export function mapLastMethodErrors<T extends (options: never) => DBAdapter>(factory: T): T {
  const wrapped = (options: never) => {
    const adapter = factory(options);
    const mapped =
      <A extends unknown[], R>(fn: (...args: A) => Promise<R>) =>
      async (...args: A) => {
        try {
          return await fn(...args);
        } catch (error) {
          throw asLastMethodError(error);
        }
      };
    adapter.delete = mapped(adapter.delete);
    adapter.deleteMany = mapped(adapter.deleteMany);
    adapter.transaction = mapped(adapter.transaction);
    return adapter;
  };
  return wrapped as T;
}

export async function assertCanRemovePassword(adapter: DBAdapter, userId: string) {
  if ((await listPasskeyIds(adapter, userId)).length === 0) {
    throw new APIError("BAD_REQUEST", { message: lastMethodMessage });
  }
}

const managedElsewhere = [
  "/unlink-account",
  "/change-password",
  "/set-password",
  "/reset-password",
  "/request-password-reset",
  "/sign-in/email",
  "/sign-up/email",
];

export function signInMethodGuard({ passwordEnabled }: { passwordEnabled: boolean }) {
  return {
    id: "sign-in-method-guard",
    hooks: {
      after: [
        {
          matcher: (ctx) => ctx.path === "/passkey/delete-passkey",
          handler: createAuthMiddleware(async (ctx) => {
            if (ctx.context.returned instanceof Error) return;
            const session = await getSessionFromCtx(ctx);
            if (session)
              await revokeOtherSessions(ctx.context, session.user.id, session.session.token);
          }),
        },
      ],
      before: [
        {
          matcher: (ctx) => ctx.path === "/passkey/delete-passkey",
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            const id = (ctx.body as { id?: unknown } | undefined)?.id;
            if (!session || typeof id !== "string") return;
            await assertCanRemovePasskey(ctx.context.adapter, session.user.id, id, passwordEnabled);
          }),
        },
        {
          matcher: (ctx) =>
            ctx.path === "/passkey/generate-register-options" ||
            ctx.path === "/passkey/verify-registration" ||
            ctx.path === "/passkey/delete-passkey",
          handler: createAuthMiddleware(async (ctx) => {
            const session = await getSessionFromCtx(ctx);
            if (session) assertFreshSession(session.session);
          }),
        },
        {
          matcher: (ctx) => managedElsewhere.includes(ctx.path ?? ""),
          handler: createAuthMiddleware(async () => {
            throw new APIError("FORBIDDEN", {
              message: "Sign-in methods are managed in settings.",
            });
          }),
        },
      ],
    },
  } satisfies BetterAuthPlugin;
}
