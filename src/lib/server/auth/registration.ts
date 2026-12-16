import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { APIError, type DBAdapter } from "better-auth";
import { inviteHeader, setupTokenHeader, type RegistrationContext } from "../../auth-context";
import { canSignUp } from "../authz";
import { inviteStatus, pendingInviteWhere, type InviteRow } from "./invite-state";

export const inviteTtlMs = 7 * 24 * 60 * 60 * 1000;
const maxNameLength = 100;

export function parseContext(raw: string | null | undefined): RegistrationContext {
  let value: unknown;
  try {
    value = JSON.parse(raw ?? "");
  } catch {
    throw new APIError("BAD_REQUEST", { message: "Missing registration details" });
  }
  const { name } = (value ?? {}) as Record<string, unknown>;
  const trimmed = typeof name === "string" ? name.trim() : "";
  if (!trimmed || trimmed.length > maxNameLength) {
    throw new APIError("BAD_REQUEST", { message: "Enter a name" });
  }
  return { name: trimmed };
}

export function inviteFromHeaders(headers: Headers | undefined) {
  return headers?.get(inviteHeader) || undefined;
}

export type SetupGate = { expected?: string; provided?: string };

export function setupGateFrom(expected: string | undefined, headers: Headers | undefined) {
  return { expected, provided: headers?.get(setupTokenHeader)?.trim() || undefined };
}

export function setupTokenAccepted({ expected, provided }: SetupGate) {
  if (!expected) return true;
  return timingSafeEqual(
    createHash("sha256").update(expected).digest(),
    createHash("sha256")
      .update(provided ?? "")
      .digest(),
  );
}

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hasUsers(adapter: DBAdapter) {
  return (await adapter.count({ model: "user" })) > 0;
}

function usableInviteWhere(token: string) {
  return [{ field: "tokenHash", value: hashToken(token) }, ...pendingInviteWhere()];
}

export async function hasUsableInvite(adapter: DBAdapter, token: string | undefined) {
  if (!token) return false;
  const found = await adapter.findOne({ model: "invite", where: usableInviteWhere(token) });
  return found !== null;
}

export async function isSignupOpen(adapter: DBAdapter, token?: string) {
  return canSignUp({
    usersExist: await hasUsers(adapter),
    hasUsableInvite: await hasUsableInvite(adapter, token),
  });
}

export async function createInvite(adapter: DBAdapter, createdBy: string, now = new Date()) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(now.getTime() + inviteTtlMs);
  await adapter.create({
    model: "invite",
    data: { id: randomUUID(), tokenHash: hashToken(token), createdBy, createdAt: now, expiresAt },
    forceAllowId: true,
  });
  return { token, expiresAt };
}

export async function listInvites(adapter: DBAdapter, createdBy: string, now = new Date()) {
  const rows = await adapter.findMany<InviteRow>({
    model: "invite",
    where: [{ field: "createdBy", value: createdBy }],
    sortBy: { field: "createdAt", direction: "desc" },
  });
  const usedByIds = rows.flatMap((row) => (row.usedBy ? [row.usedBy] : []));
  const users = usedByIds.length
    ? await adapter.findMany<{ id: string; name: string }>({
        model: "user",
        where: [{ field: "id", operator: "in", value: usedByIds }],
      })
    : [];
  const names = new Map(users.map((u) => [u.id, u.name]));
  return rows.map((row) => ({
    id: row.id,
    status: inviteStatus(row, now),
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    usedAt: row.usedAt,
    usedByName: row.usedBy ? (names.get(row.usedBy) ?? null) : null,
  }));
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function findInvite(adapter: DBAdapter, id: string) {
  if (!uuidPattern.test(id)) return null;
  return adapter.findOne<InviteRow>({ model: "invite", where: [{ field: "id", value: id }] });
}

export async function revokeInvite(adapter: DBAdapter, id: string) {
  await adapter.update({
    model: "invite",
    where: [{ field: "id", value: id }, ...pendingInviteWhere()],
    update: { revokedAt: new Date() },
  });
}

const closed = () =>
  new APIError("FORBIDDEN", {
    message: "Signup is closed. Ask an existing user for an invite link.",
  });

const wrongSetupToken = () =>
  new APIError("FORBIDDEN", { message: "The setup token is missing or wrong." });

function assertSignupAllowed(usersExist: boolean, hasUsableInvite: boolean) {
  if (!canSignUp({ usersExist, hasUsableInvite })) throw closed();
}

export async function resolveNewUser(
  adapter: DBAdapter,
  rawContext: string | null | undefined,
  invite?: string,
  gate: SetupGate = {},
) {
  const { name } = parseContext(rawContext);
  const usersExist = await hasUsers(adapter);
  assertSignupAllowed(usersExist, await hasUsableInvite(adapter, invite));
  if (!usersExist && !setupTokenAccepted(gate)) throw wrongSetupToken();
  return { id: randomUUID(), name };
}

export async function completeRegistration(
  adapter: DBAdapter,
  user: { id: string; name: string },
  rawContext: string | null | undefined,
  invite?: string,
  extra: { username?: string } = {},
  gate: SetupGate = {},
) {
  const existing = await adapter.findOne({
    model: "user",
    where: [{ field: "id", value: user.id }],
  });
  if (existing) return;

  parseContext(rawContext);
  const first = !(await hasUsers(adapter));
  assertSignupAllowed(!first, invite !== undefined);
  if (first && !setupTokenAccepted(gate)) throw wrongSetupToken();

  await adapter.create({
    model: "user",
    data: {
      id: user.id,
      name: user.name,
      email: `${user.id}@magpie.invalid`,
      emailVerified: false,
      ...extra,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    forceAllowId: true,
  });

  if (first) {
    await adapter.deleteMany({ model: "appSetup", where: [{ field: "firstUserId", value: null }] });
    await adapter.create({
      model: "appSetup",
      data: { id: 1, firstUserId: user.id, claimedAt: new Date() },
      forceAllowId: true,
    });
    return;
  }

  const claimed = await adapter.update({
    model: "invite",
    where: usableInviteWhere(invite!),
    update: { usedAt: new Date(), usedBy: user.id },
  });
  if (!claimed) throw closed();
}

export class InviteLimitError extends Error {}

export async function assertInviteCapacity(
  adapter: DBAdapter,
  createdBy: string,
  maxPending: number,
  now = new Date(),
) {
  const pending = (await listInvites(adapter, createdBy, now)).filter(
    (invite) => invite.status === "pending",
  );
  if (pending.length >= maxPending) {
    throw new InviteLimitError(
      `You already have ${maxPending} pending invites. Revoke one or wait for them to be used or expire.`,
    );
  }
}
