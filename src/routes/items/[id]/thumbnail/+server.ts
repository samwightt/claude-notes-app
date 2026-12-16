import { error } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { serveItemImage } from "../../../../lib/server/items/serve";
import { getStorage } from "../../../../lib/server/storage";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  const user = requireUser(locals.user);
  const response = await serveItemImage(
    { db, storage: getStorage() },
    user.id,
    params.id,
    "thumbnail",
  );
  if (!response) error(404, "No thumbnail for this item");
  return response;
};
