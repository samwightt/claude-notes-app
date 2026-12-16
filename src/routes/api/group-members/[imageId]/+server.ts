import { json } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { moveInGroup, removeMember } from "../../../../lib/server/groups";
import { asId, asPosition, mapGroupErrors, readJson } from "../../../../lib/server/groups-http";
import type { RequestHandler } from "./$types";

export const PATCH: RequestHandler = async ({ params, request, locals }) => {
  const user = requireUser(locals.user);
  const body = await readJson(request);
  const position = asPosition(body.position, true) as number;
  await mapGroupErrors(() => moveInGroup(db, user.id, asId(params.imageId, "imageId"), position));
  return json({ ok: true });
};

export const DELETE: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  await mapGroupErrors(() => removeMember(db, user.id, asId(params.imageId, "imageId")));
  return json({ ok: true });
};
