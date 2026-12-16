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

async function send(url: string, init: RequestInit) {
  const response = await fetch(url, init).catch(() => null);
  return !!response?.ok;
}

export const moveMember = (imageId: string, position: number) =>
  send(`/api/group-members/${imageId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ position }),
  });

export const removeMember = (imageId: string) =>
  send(`/api/group-members/${imageId}`, { method: "DELETE" });

export const ungroup = (groupId: string) => send(`/api/groups/${groupId}`, { method: "DELETE" });
