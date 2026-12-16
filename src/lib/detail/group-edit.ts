import { sendJson } from "#lib/http/send-json.js";

export function moveTarget(ids: string[], id: string, delta: -1 | 1) {
  const index = ids.indexOf(id);
  const target = index + delta;
  if (index < 0 || target < 0 || target >= ids.length) return null;
  return target;
}

export function nextSelection(ids: string[], id: string | null, delta: -1 | 1) {
  const index = id ? ids.indexOf(id) : -1;
  if (index < 0) return ids[delta === 1 ? 0 : ids.length - 1] ?? null;
  return ids[Math.min(Math.max(index + delta, 0), ids.length - 1)];
}

export const moveMember = async (imageId: string, position: number) =>
  (await sendJson(`/api/group-members/${imageId}`, { method: "PATCH", body: { position } })).ok;

export const removeMember = async (imageId: string) =>
  (await sendJson(`/api/group-members/${imageId}`, { method: "DELETE" })).ok;

export const ungroup = async (groupId: string) =>
  (await sendJson(`/api/groups/${groupId}`, { method: "DELETE" })).ok;
