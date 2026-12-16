export type InviteStatus = "pending" | "used" | "expired" | "revoked";

export type InviteRow = {
  id: string;
  createdBy: string;
  createdAt: Date;
  expiresAt: Date;
  usedAt: Date | null;
  usedBy: string | null;
  revokedAt: Date | null;
};

export function inviteStatus(
  row: Pick<InviteRow, "usedAt" | "revokedAt" | "expiresAt">,
  now = new Date(),
): InviteStatus {
  if (row.usedAt) return "used";
  if (row.revokedAt) return "revoked";
  return row.expiresAt <= now ? "expired" : "pending";
}

export function pendingInviteWhere(now = new Date()) {
  return [
    { field: "usedAt", value: null },
    { field: "revokedAt", value: null },
    { field: "expiresAt", operator: "gt" as const, value: now },
  ];
}
