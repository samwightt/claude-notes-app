import { APIError, type BetterAuthPlugin, type DBAdapter } from "better-auth";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";

export const lastPasskeyMessage = "You can't remove your last passkey.";

export async function assertNotLastPasskey(adapter: DBAdapter, userId: string, passkeyId: string) {
  const own = await adapter.findMany<{ id: string }>({
    model: "passkey",
    where: [{ field: "userId", value: userId }],
  });
  if (own.length <= 1 && own.some((row) => row.id === passkeyId)) {
    throw new APIError("BAD_REQUEST", { message: lastPasskeyMessage });
  }
}

export const lastPasskeyGuard = {
  id: "last-passkey-guard",
  hooks: {
    before: [
      {
        matcher: (ctx) => ctx.path === "/passkey/delete-passkey",
        handler: createAuthMiddleware(async (ctx) => {
          const session = await getSessionFromCtx(ctx);
          const id = (ctx.body as { id?: unknown } | undefined)?.id;
          if (!session || typeof id !== "string") return;
          await assertNotLastPasskey(ctx.context.adapter, session.user.id, id);
        }),
      },
    ],
  },
} satisfies BetterAuthPlugin;
