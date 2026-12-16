import { error, json } from "@sveltejs/kit";
import { db } from "../../../../../lib/server/db";
import { requireUser } from "../../../../../lib/server/authz";
import { library } from "../../../../../lib/server/library";
import { findDuplicates } from "../../../../../lib/server/images/duplicates";
import { isUuid } from "../../../../../lib/server/validation";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  if (!isUuid(params.id)) error(404);
  const owned = library(db, user.id);
  const item = await owned.items.find(params.id);
  if (!item) error(404);
  return json(await findDuplicates(db, params.id, { scope: owned.items.owned(owned.items.live) }));
};
