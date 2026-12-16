import { json } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { deleteGroup } from "../../../../lib/server/groups";
import { asId, mapGroupErrors } from "../../../../lib/server/groups-http";
import type { RequestHandler } from "./$types";

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  await mapGroupErrors(() => deleteGroup(db, user.id, asId(params.id, "id")));
  return json({ ok: true });
};
