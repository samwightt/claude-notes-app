import { error } from "@sveltejs/kit";
import { authz, requireUser, type Viewer } from "../authz";
import { db } from "../db";
import { library } from "../library";

export async function setTrashed(locals: { user?: Viewer }, id: string, trashed: boolean) {
  const user = requireUser(locals.user);
  const owned = library(db, user.id);
  const item = await owned.items.find(id);
  if (item?.kind !== "image") error(404, "Image not found");
  const rule = { type: "item", userId: item.userId } as const;
  if (!(await authz(db).canDelete(user, rule))) error(404, "Image not found");
  const changed = trashed ? await owned.items.trash(id) : await owned.items.restore(id);
  if (!changed) error(409, trashed ? "Image is already in the trash" : "Image is not in the trash");
  return new Response(null, { status: 204 });
}
