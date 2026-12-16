import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { db } from "../../../../../lib/server/db";
import { library } from "../../../../../lib/server/library";
import { findDuplicates } from "../../../../../lib/server/images/duplicates";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ params, locals }) => {
  if (!locals.user) error(401);
  if (!v.is(v.pipe(v.string(), v.uuid()), params.id)) error(404);
  return json(
    await findDuplicates(db, params.id, { scope: library(db, locals.user.id).items.owned() }),
  );
};
