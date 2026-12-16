import { error } from "@sveltejs/kit";
import * as v from "valibot";
import { boardViewSchema } from "../../../../lib/grid/board-view";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { library } from "../../../../lib/server/library";
import type { RequestHandler } from "./$types";

export const PUT: RequestHandler = async ({ request, locals }) => {
  const user = requireUser(locals.user, "Sign in to change settings.");
  const parsed = v.safeParse(boardViewSchema, await request.json().catch(() => null));
  if (!parsed.success) error(400, 'Send JSON like {"view": "grid"} or {"view": "table"}.');
  await library(db, user.id).settings.setBoardView(parsed.output.view);
  return new Response(null, { status: 204 });
};
