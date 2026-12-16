import { invalidateAll } from "$app/navigation";
import { toasts } from "#lib/toast/toasts.svelte.js";

export async function setTrashed(id: string, trashed: boolean) {
  const response = await fetch(`/items/${id}/${trashed ? "trash" : "restore"}`, { method: "POST" });
  if (!response.ok) {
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
