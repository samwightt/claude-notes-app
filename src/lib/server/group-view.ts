import type { Executor as Db } from "./db/types";
import { getGroup } from "./groups";
import { toDetailItem } from "./items/detail-item";

export function groupPosition(raw: string | null, count: number) {
  const parsed = Number.parseInt(raw ?? "", 10);
  if (!Number.isInteger(parsed) || parsed < 1) return 1;
  return Math.max(1, Math.min(parsed, count));
}

export async function loadGroupView(
  db: Db,
  userId: string,
  id: string,
  rawPosition: string | null,
) {
  const found = await getGroup(db, userId, id);
  if (!found || found.group.deletedAt) return null;
  const members = found.members.filter((member) => member.kind === "image" && !member.deletedAt);
  const position = groupPosition(rawPosition, members.length);
  const current = members[position - 1];
  return {
    kind: "group" as const,
    group: { id: found.group.id, title: found.group.title, description: found.group.body },
    memberIds: members.map((member) => member.id),
    position,
    item: current ? toDetailItem(current) : null,
  };
}
