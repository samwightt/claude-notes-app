import { APIError, type AuthContext, type BetterAuthPlugin, type DBAdapter } from "better-auth";
import { createAuthEndpoint, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import * as v from "valibot";
import {
  MAX_PASSWORD_LENGTH,
  genericSignInError,
  normalizeUsername,
  passwordSchema,
  usernameSchema,
} from "../../password-policy";
import { passwordPaths } from "../../password-client";
import type { Database } from "../db/types";
import { clearAttempts, reserveAttempt, userThrottleKey } from "./password-throttle";
import { recordSignIn } from "./sign-in-activity";
import { assertCanRemovePassword } from "./sign-in-methods";
import {
  completeRegistration,
  inviteFromHeaders,
  resolveNewUser,
  type SetupGate,
} from "./registration";

const disabled = () => new APIError("NOT_FOUND", { message: "Password sign-in is turned off." });
const wrongSignIn = () => new APIError("UNAUTHORIZED", { message: genericSignInError });
const wrongCurrent = () =>
  new APIError("BAD_REQUEST", { message: "Your current password is wrong." });
const throttled = (retryAfterSeconds: number) =>
  new APIError(
    "TOO_MANY_REQUESTS",
    { message: "Too many sign-in attempts. Try again later." },
    { "Retry-After": String(retryAfterSeconds) },
  );
const usernameTaken = () => new APIError("BAD_REQUEST", { message: "That username is taken." });

function firstIssue(issues: [v.BaseIssue<unknown>, ...v.BaseIssue<unknown>[]]) {
  return new APIError("BAD_REQUEST", { message: issues[0].message });
}

function parseBody<TSchema extends v.GenericSchema>(schema: TSchema, body: unknown) {
  const result = v.safeParse(schema, body);
  if (!result.success) throw firstIssue(result.issues);
  return result.output;
}

const signInBody = v.object({
  username: v.string(),
  password: v.string(),
  rememberMe: v.optional(v.boolean()),
});
const signUpBody = v.object({
  context: v.string(),
  username: usernameSchema,
  password: passwordSchema,
});
const setBody = v.object({
  username: v.optional(usernameSchema),
  newPassword: passwordSchema,
  currentPassword: v.optional(v.string()),
});
const removeBody = v.object({ currentPassword: v.string() });

const dummyHashes = new WeakMap<object, Promise<string>>();

function dummyHash(ctx: AuthContext) {
  const cached = dummyHashes.get(ctx);
  if (cached) return cached;
  const hash = ctx.password.hash("magpie-timing-equalizer");
  dummyHashes.set(ctx, hash);
  return hash;
}

async function findUserByUsername(adapter: DBAdapter, username: string) {
  return adapter.findOne<{ id: string }>({
    model: "user",
    where: [{ field: "username", value: normalizeUsername(username) }],
  });
}

async function startSession(
  ctx: Parameters<typeof setSessionCookie>[0],
  context: AuthContext,
  userId: string,
  rememberMe = true,
) {
  const session = await context.internalAdapter.createSession(userId, !rememberMe);
  const user = await context.internalAdapter.findUserById(userId);
  if (!session || !user) throw new APIError("INTERNAL_SERVER_ERROR");
  await setSessionCookie(ctx, { session, user }, !rememberMe);
}

async function verifyCurrentPassword(context: AuthContext, hash: string, password: string) {
  return (
    password.length <= MAX_PASSWORD_LENGTH && (await context.password.verify({ hash, password }))
  );
}

async function checkCurrentPassword(
  db: Database,
  context: AuthContext,
  userId: string,
  hash: string,
  password: string,
) {
  const key = userThrottleKey(userId);
  const reservation = await reserveAttempt(db, key);
  if (!reservation.allowed) throw throttled(reservation.retryAfterSeconds);
  if (!(await verifyCurrentPassword(context, hash, password))) throw wrongCurrent();
  await clearAttempts(db, key);
}

async function revokeOtherSessions(ctx: AuthContext, userId: string, keepToken: string) {
  const sessions = await ctx.internalAdapter.listSessions(userId);
  for (const session of sessions) {
    if (session.token !== keepToken) await ctx.internalAdapter.deleteSession(session.token);
  }
}

const rule = (path: string, window: number, max: number) => ({
  pathMatcher: (candidate: string) => candidate === path,
  window,
  max,
});

export function passwordAuth({
  enabled,
  db,
  setupGate,
}: {
  enabled: boolean;
  db: Database;
  setupGate: SetupGate;
}) {
  return {
    id: "magpie-password",
    schema: {
      user: {
        fields: { username: { type: "string", required: false, unique: true, input: false } },
      },
    },
    rateLimit: [
      rule(passwordPaths.signIn, 60, 5),
      rule(passwordPaths.signUp, 60, 5),
      rule(passwordPaths.set, 300, 5),
      rule(passwordPaths.remove, 300, 5),
    ],
    endpoints: {
      passwordSignIn: createAuthEndpoint(
        passwordPaths.signIn,
        { method: "POST", body: v.any() },
        async (ctx) => {
          if (!enabled) throw disabled();
          const parsed = v.safeParse(signInBody, ctx.body);
          if (
            !parsed.success ||
            parsed.output.password.length > MAX_PASSWORD_LENGTH ||
            parsed.output.username.includes(":")
          ) {
            throw wrongSignIn();
          }
          const { username, password, rememberMe } = parsed.output;
          const reservation = await reserveAttempt(db, normalizeUsername(username));
          if (!reservation.allowed) throw throttled(reservation.retryAfterSeconds);
          const user = await findUserByUsername(ctx.context.adapter, username);
          const account = user
            ? await ctx.context.internalAdapter.findCredentialAccount(user.id)
            : null;
          const hash = account?.password ?? (await dummyHash(ctx.context));
          const matches = await ctx.context.password.verify({ hash, password });
          if (user && !(account?.password && matches)) {
            await recordSignIn(db, user.id, {
              method: "password",
              success: false,
              headers: ctx.headers,
            });
          }
          if (!user || !account?.password || !matches) throw wrongSignIn();
          await clearAttempts(db, normalizeUsername(username));
          await startSession(ctx, ctx.context, user.id, rememberMe);
          await recordSignIn(db, user.id, {
            method: "password",
            success: true,
            headers: ctx.headers,
          });
          return ctx.json({ ok: true });
        },
      ),

      passwordSignUp: createAuthEndpoint(
        passwordPaths.signUp,
        { method: "POST", body: v.any() },
        async (ctx) => {
          if (!enabled) throw disabled();
          const body = parseBody(signUpBody, ctx.body);
          const invite = inviteFromHeaders(ctx.headers);
          const setupAccepted = setupGate(ctx.headers);
          const user = await resolveNewUser(
            ctx.context.adapter,
            body.context,
            invite,
            setupAccepted,
          );
          const username = normalizeUsername(body.username);
          const hash = await ctx.context.password.hash(body.password);
          try {
            await ctx.context.adapter.transaction(async (trx) => {
              const adapter = trx as unknown as DBAdapter;
              if (await findUserByUsername(adapter, username)) throw usernameTaken();
              await completeRegistration(adapter, user, body.context, invite, setupAccepted, {
                username,
              });
              await adapter.create({
                model: "account",
                data: {
                  userId: user.id,
                  providerId: "credential",
                  accountId: user.id,
                  password: hash,
                  createdAt: new Date(),
                  updatedAt: new Date(),
                },
              });
            });
          } catch (error) {
            if (error instanceof APIError) throw error;
            if (await findUserByUsername(ctx.context.adapter, username)) throw usernameTaken();
            throw error;
          }
          await startSession(ctx, ctx.context, user.id);
          return ctx.json({ ok: true });
        },
      ),

      passwordSet: createAuthEndpoint(
        passwordPaths.set,
        { method: "POST", body: v.any() },
        async (ctx) => {
          if (!enabled) throw disabled();
          const session = await getSessionFromCtx(ctx);
          if (!session) throw new APIError("UNAUTHORIZED");
          const body = parseBody(setBody, ctx.body);
          const userId = session.user.id;
          const account = await ctx.context.internalAdapter.findCredentialAccount(userId);
          const hash = await ctx.context.password.hash(body.newPassword);

          if (account?.password) {
            await checkCurrentPassword(
              db,
              ctx.context,
              userId,
              account.password,
              body.currentPassword ?? "",
            );
            await ctx.context.internalAdapter.updatePassword(userId, hash);
            await revokeOtherSessions(ctx.context, userId, session.session.token);
            return ctx.json({ ok: true });
          }

          if (!body.username) throw new APIError("BAD_REQUEST", { message: "Enter a username" });
          const username = normalizeUsername(body.username);
          const taken = await findUserByUsername(ctx.context.adapter, username);
          if (taken && taken.id !== userId) throw usernameTaken();
          try {
            await ctx.context.internalAdapter.updateUser(userId, { username });
          } catch (error) {
            const raced = await findUserByUsername(ctx.context.adapter, username);
            if (raced && raced.id !== userId) throw usernameTaken();
            throw error;
          }
          if (account) await ctx.context.internalAdapter.updatePassword(userId, hash);
          else {
            await ctx.context.internalAdapter.linkAccount({
              userId,
              providerId: "credential",
              accountId: userId,
              password: hash,
            });
          }
          return ctx.json({ ok: true });
        },
      ),

      passwordRemove: createAuthEndpoint(
        passwordPaths.remove,
        { method: "POST", body: v.any() },
        async (ctx) => {
          if (!enabled) throw disabled();
          const session = await getSessionFromCtx(ctx);
          if (!session) throw new APIError("UNAUTHORIZED");
          const { currentPassword } = parseBody(removeBody, ctx.body);
          const userId = session.user.id;
          const account = await ctx.context.internalAdapter.findCredentialAccount(userId);
          if (!account?.password)
            throw new APIError("BAD_REQUEST", { message: "No password is set." });
          await checkCurrentPassword(db, ctx.context, userId, account.password, currentPassword);
          await assertCanRemovePassword(ctx.context.adapter, userId);
          await ctx.context.internalAdapter.deleteAccount(account.id);
          await ctx.context.internalAdapter.updateUser(userId, { username: null });
          return ctx.json({ ok: true });
        },
      ),
    },
  } satisfies BetterAuthPlugin;
}
