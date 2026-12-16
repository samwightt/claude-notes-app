import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { db } from "../../../../../lib/server/db";
import { authz, requireUser } from "../../../../../lib/server/authz";
import { library } from "../../../../../lib/server/library";
import { findDuplicates } from "../../../../../lib/server/images/duplicates";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  if (!v.is(v.pipe(v.string(), v.uuid()), params.id)) error(404);
  const owned = library(db, user.id);
  const item = await owned.items.find(params.id);
  if (!item || !(await authz(db).canView(user, { type: "item", userId: item.userId }))) error(404);
  return json(await findDuplicates(db, params.id, { scope: owned.items.owned() }));
};
