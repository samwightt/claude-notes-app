import { error, json } from "@sveltejs/kit";
import * as v from "valibot";
import { densitySchema } from "../../../lib/density";
import { requireUser } from "../../../lib/server/authz";
import { db } from "../../../lib/server/db";
import { library } from "../../../lib/server/library";
import type { RequestHandler } from "./$types";

export const PUT: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user, "Sign in to change the density.");
  const parsed = v.safeParse(densitySchema, await request.json().catch(() => null));
  if (!parsed.success) error(400, parsed.issues[0].message);
  await library(db, user.id).settings.setDensity(parsed.output.density);
  return json({ density: parsed.output.density });
};
