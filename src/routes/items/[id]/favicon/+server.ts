import { error } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { serveLinkImage } from "../../../../lib/server/items/serve";
import { getStorage } from "../../../../lib/server/storage";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  const response = await serveLinkImage(
    { db, storage: getStorage() },
    user.id,
    params.id,
    "favicon",
  );
  if (!response) error(404, "No favicon for this item");
  return response;
};
