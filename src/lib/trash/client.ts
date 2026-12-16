import { invalidateAll } from "$app/navigation";
import { toasts } from "#lib/toast/toasts.svelte.js";

export async function setTrashed(id: string, trashed: boolean) {
  const response = await fetch(`/items/${id}/${trashed ? "trash" : "restore"}`, { method: "POST" });
  if (!response.ok) {
    toasts.error(trashed ? "Could not move the image to the trash" : "Could not restore the image");
    return false;
  }
  toasts.success(trashed ? "Moved to trash" : "Restored");
  await invalidateAll();
  return true;
}
