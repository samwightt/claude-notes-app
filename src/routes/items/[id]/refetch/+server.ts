import { error } from "@sveltejs/kit";
import { requireUser } from "../../../../lib/server/authz";
import { db } from "../../../../lib/server/db";
import { requestRefetch } from "../../../../lib/server/jobs/fetch-link";
import { enqueueFetchLink } from "../../../../lib/server/jobs/queue";
import { library } from "../../../../lib/server/library";
import type { RequestHandler } from "./$types";

export const POST: RequestHandler = async ({ locals, params }) => {
  const user = requireUser(locals.user, "Sign in to refetch links.");
  const link = await library(db, user.id).items.find(params.id);
  if (link?.kind !== "link" || link.deletedAt) error(404, "Link not found");
  if (!(await requestRefetch(link.id, user.id, { db, enqueue: enqueueFetchLink }))) {
    error(404, "Link not found");
  }
  return new Response(null, { status: 202 });
};
