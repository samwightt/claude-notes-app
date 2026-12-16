import { error } from "@sveltejs/kit";
import { db } from "../../../../lib/server/db";
import { serveItemImage } from "../../../../lib/server/items/serve";
import { getStorage } from "../../../../lib/server/storage";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) error(401);
  const response = await serveItemImage(
    { db, storage: getStorage() },
    locals.user.id,
    params.id,
    "thumbnail",
  );
  if (!response) error(404, "No thumbnail for this item");
  return response;
};
