import { invalidateAll } from "$app/navigation";
import { sendJson } from "#lib/http/send-json.js";
import { toasts } from "#lib/toast/toasts.svelte.js";

export async function requestTrashed(id: string, trashed: boolean) {
  const { ok } = await sendJson(`/items/${id}/${trashed ? "trash" : "restore"}`, {
    method: "POST",
  });
  return ok;
}

export async function setTrashed(id: string, trashed: boolean) {
  if (!(await requestTrashed(id, trashed))) {
    toasts.error(trashed ? "Could not move the item to the trash" : "Could not restore the item");
    return false;
  }
  if (trashed) {
    toasts.success("Moved to trash", {
      action: { label: "Undo", run: () => void setTrashed(id, false) },
      hideAfter: 8000,
    });
  } else {
    toasts.success("Restored");
  }
  await invalidateAll();
  return true;
}
