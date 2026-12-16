import { createHash, randomBytes, randomUUID } from "node:crypto";
import { APIError, type DBAdapter } from "better-auth";
import { inviteHeader, type RegistrationContext } from "../../auth-context";
import { canSignUp } from "../authz";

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

export function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function hasUsers(adapter: DBAdapter) {
  return (await adapter.count({ model: "user" })) > 0;
}

function usableInviteWhere(token: string) {
  return [
    { field: "tokenHash", value: hashToken(token) },
    { field: "usedAt", value: null },
    { field: "revokedAt", value: null },
    { field: "expiresAt", operator: "gt" as const, value: new Date() },
  ];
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

export type InviteStatus = "pending" | "used" | "expired" | "revoked";

type InviteRow = {
  id: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  usedBy: string | null;
  revokedAt: Date | null;
};

export function inviteStatus(row: InviteRow, now = new Date()): InviteStatus {
  if (row.usedAt) return "used";
  if (row.revokedAt) return "revoked";
  return row.expiresAt <= now ? "expired" : "pending";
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

export async function revokeInvite(adapter: DBAdapter, createdBy: string, id: string) {
  const owned = [
    { field: "id", value: id },
    { field: "createdBy", value: createdBy },
  ];
  const row = await adapter.findOne<InviteRow>({ model: "invite", where: owned });
  if (!row) return "missing" as const;
  if (!row.usedAt && !row.revokedAt) {
    await adapter.update({
      model: "invite",
      where: [...owned, { field: "usedAt", value: null }, { field: "revokedAt", value: null }],
      update: { revokedAt: new Date() },
    });
  }
  return "ok" as const;
}

const closed = () =>
  new APIError("FORBIDDEN", {
    message: "Signup is closed. Ask an existing user for an invite link.",
  });

export async function resolveNewUser(
  adapter: DBAdapter,
  rawContext: string | null | undefined,
  invite?: string,
) {
  const { name } = parseContext(rawContext);
  if (!(await isSignupOpen(adapter, invite))) throw closed();
  return { id: randomUUID(), name };
}

export async function completeRegistration(
  adapter: DBAdapter,
  user: { id: string; name: string },
  rawContext: string | null | undefined,
  invite?: string,
  extra: { username?: string } = {},
) {
  const existing = await adapter.findOne({
    model: "user",
    where: [{ field: "id", value: user.id }],
  });
  if (existing) return;

  parseContext(rawContext);
  const first = !(await hasUsers(adapter));
  if (!canSignUp({ usersExist: !first, hasUsableInvite: invite !== undefined })) throw closed();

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
