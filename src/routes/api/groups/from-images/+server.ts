import { error, json } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { MAX_GROUP_BATCH, groupMany } from "../../../../lib/server/groups";
import { asId, mapGroupErrors, readJson } from "../../../../lib/server/groups-http";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user);
  const body = await readJson(request);
  if (!Array.isArray(body.ids)) error(400, "ids is required.");
  if (body.ids.length > MAX_GROUP_BATCH)
    error(400, `Group at most ${MAX_GROUP_BATCH} images at once.`);
  const ids = body.ids.map((id, index) => asId(id, `ids[${index}]`));
  const { groupId, grouped } = await mapGroupErrors(() => groupMany(db, user.id, ids));
  return json({ groupId, grouped });
};
