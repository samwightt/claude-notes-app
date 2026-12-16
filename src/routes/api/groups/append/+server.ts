import { json } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { appendToGroup } from "../../../../lib/server/groups";
import { asId, asPosition, mapGroupErrors, readJson } from "../../../../lib/server/groups-http";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user);
  const body = await readJson(request);
  const targetId = asId(body.targetId, "targetId");
  const imageId = asId(body.imageId, "imageId");
  const position = asPosition(body.position);
  const groupId = await mapGroupErrors(() =>
    appendToGroup(db, user.id, targetId, imageId, position),
  );
  return json({ groupId });
};
