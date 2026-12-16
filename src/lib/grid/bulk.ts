import { invalidateAll } from "$app/navigation";
import { sendJson } from "#lib/http/send-json.js";
import { requestTrashed } from "#lib/trash/client.js";
import { toasts } from "#lib/toast/toasts.svelte.js";

const noun = (count: number) => (count === 1 ? "1 item" : `${count} items`);

export async function restoreMany(ids: string[]) {
  const results = await Promise.all(ids.map((id) => requestTrashed(id, false)));
  if (results.some((ok) => !ok)) toasts.error("Could not restore every item");
  await invalidateAll();
}

export async function trashMany(ids: string[]) {
  const results = await Promise.all(ids.map((id) => requestTrashed(id, true)));
  const moved = ids.filter((_, index) => results[index]);
  if (moved.length < ids.length)
    toasts.error(`Could not move ${noun(ids.length - moved.length)} to the trash`);
  if (moved.length) {
    toasts.success(`Moved ${noun(moved.length)} to trash`, {
      action: { label: "Undo", run: () => void restoreMany(moved) },
      hideAfter: 8000,
    });
  }
  await invalidateAll();
  return moved.length > 0;
}

export async function tagMany(ids: string[], name: string) {
  const response = await sendJson("/api/items/tags", { method: "POST", body: { ids, name } });
  if (!response.ok) {
    toasts.error("Could not add the tag");
    return false;
  }
  const { tagged } = response.data as { tagged: number };
  toasts.success(`Tagged ${noun(tagged)} “${name}”`);
  await invalidateAll();
  return true;
}

export async function groupImages(ids: string[]) {
  let target = ids[0];
  for (const imageId of ids.slice(1)) {
    const response = await sendJson("/api/groups/append", {
      method: "POST",
      body: { targetId: target, imageId },
    });
    if (!response.ok) {
      toasts.error("Could not group the images");
      await invalidateAll();
      return false;
    }
    target = (response.data as { groupId: string }).groupId;
  }
  toasts.success(`Grouped ${ids.length} images`);
  await invalidateAll();
  return true;
}
